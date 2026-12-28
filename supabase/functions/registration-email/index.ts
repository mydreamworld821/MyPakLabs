// Registration emails: announces a brand-new account (welcome to the user, notice to the admin)
// and gives admins the delivery log with a retry. The account's creation time and sign-in
// method are read from Firebase with the caller's verified token, never from the request.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { authenticate, isEmail } from "../_shared/caller.ts";
import { adminRecipients, deliverEmail, fingerprint, queueAndSend, type EmailEvent } from "../_shared/registration-emails/outbox.ts";

// The public Firebase web key (the same one the website ships); it only identifies the project.
const FIREBASE_WEB_KEY = "AIzaSyBzbEiCWMb9HEwr384CssUNH86LLacEQF4";
// An account counts as "just created" for this long, so a slow first sign-in is still welcomed.
const NEW_ACCOUNT_WINDOW_MS = 48 * 60 * 60 * 1000;
const STUCK_MS = 5 * 60 * 1000;

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("registered") }),
  // Staff: tell an applicant the answer (or the remarks) saved on their doctor, nurse or pharmacy application.
  z.object({ action: z.literal("decision"), kind: z.enum(["doctor", "nurse", "pharmacy"]), id: z.string().uuid() }),
  z.object({ action: z.literal("log"), status: z.enum(["all", "pending", "sending", "sent", "failed"]).default("all") }),
  z.object({ action: z.literal("retry"), id: z.string().uuid().optional() }),
]);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const caller = await authenticate(req);
  if (!caller) return json({ error: "Please sign in again." }, 401);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const input = parsed.data;

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    if (input.action === "registered") {
      const lookup = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_WEB_KEY}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: caller.token }),
      });
      const account = (await lookup.json().catch(() => null))?.users?.[0];
      if (!lookup.ok || !account || account.localId !== caller.uid) return json({ ok: true, queued: 0 });
      const createdAt = Number(account.createdAt);
      if (!createdAt || Date.now() - createdAt > NEW_ACCOUNT_WINDOW_MS) return json({ ok: true, queued: 0, new: false });

      const providers: string[] = (account.providerUserInfo ?? []).map((item: { providerId?: string }) => item.providerId);
      const google = providers.includes("google.com");
      const email = caller.email ?? (typeof account.email === "string" ? account.email.toLowerCase() : null);
      const payload = {
        uid: caller.uid,
        name: typeof account.displayName === "string" ? account.displayName.slice(0, 120) : "",
        email,
        method: google ? "Google Sign-In" : providers.includes("password") ? "Email and password" : "Other",
        registered_at: new Date(createdAt).toISOString(),
      };
      const events: EmailEvent[] = [{
        key: `user_registered:${caller.uid}:admin`, type: "user_registered", template: "new-user-admin",
        audience: "admin", recipients: adminRecipients(), payload,
      }];
      // The welcome email goes only to a Google account's own verified address.
      if (google && caller.email) {
        events.push({
          key: `user_registered:${caller.uid}:welcome`, type: "user_registered", template: "welcome",
          audience: "user", recipients: [caller.email], payload,
        });
      }
      return json({ ok: true, new: true, queued: await queueAndSend(admin, events) });
    }

    if (input.action === "decision") {
      if (!caller.isStaff) return json({ error: "Staff only." }, 403);
      // Everything in the email is read from the saved record, never from the request.
      const source = {
        doctor: { table: "doctors", columns: "id, full_name, email, status", role: "Doctor", path: "/doctor-dashboard", statusPath: "/doctor-register" },
        nurse: { table: "nurses", columns: "id, full_name, email, status, admin_notes", role: "Nurse", path: "/nurse-dashboard", statusPath: "/nurse-register" },
        pharmacy: { table: "medical_stores", columns: "id, name, owner_name, email, status, admin_notes", role: "Pharmacy", path: "/pharmacy-dashboard", statusPath: "/pharmacy-register" },
      }[input.kind];
      const { data: record, error } = await admin.from(source.table).select(source.columns).eq("id", input.id).maybeSingle();
      if (error) throw error;
      if (!record) return json({ error: "Record not found." }, 404);
      if (!isEmail(record.email)) return json({ ok: true, queued: 0, reason: "no_email" });
      let notes: string = record.admin_notes ?? "";
      if (input.kind === "doctor") {
        notes = (await admin.from("doctor_review_notes").select("admin_notes").eq("doctor_id", input.id).maybeSingle()).data?.admin_notes ?? "";
      }
      notes = String(notes).trim().slice(0, 2000);
      const status = String(record.status ?? "");

      // Compare with the last answer sent: the same status and remarks are not sent twice.
      const prefix = `${input.kind}_decision:${input.id}:`;
      const { data: last } = await admin.from("email_events").select("payload")
        .like("event_key", `${prefix}%`).order("created_at", { ascending: false }).limit(1).maybeSingle();
      const before = (last?.payload ?? null) as { status?: string; notes?: string } | null;
      const decided = ["approved", "rejected", "suspended"].includes(status);
      if (before ? before.status === status && (before.notes ?? "") === notes : !decided && !notes) {
        return json({ ok: true, queued: 0, reason: "nothing_new" });
      }
      const update = before ? before.status === status : !decided;
      const event: EmailEvent = {
        key: `${prefix}${status}:${fingerprint(notes)}:${Math.floor(Date.now() / 60000)}`,
        type: `${input.kind}_decision`, template: "provider-decision", audience: "user", recipients: [record.email.toLowerCase()],
        payload: {
          role: source.role, name: record.full_name ?? record.name, greeting: record.owner_name ?? record.full_name ?? record.name,
          status, notes, update, path: source.path, status_path: source.statusPath,
        },
      };
      return json({ ok: true, queued: await queueAndSend(admin, [event]) });
    }

    if (!caller.isAdmin) return json({ error: "Admins only." }, 403);

    if (input.action === "log") {
      let query = admin.from("email_events")
        .select("id, event_type, template, audience, recipients, subject, status, attempts, last_error, created_at, sent_at")
        .order("created_at", { ascending: false }).order("id").limit(300);
      if (input.status !== "all") query = query.eq("status", input.status);
      const { data, error } = await query;
      if (error) throw error;
      return json({ events: data ?? [] });
    }

    // Retry: failed emails, plus any left unfinished for more than a few minutes.
    const stuckBefore = Date.now() - STUCK_MS;
    let pick = admin.from("email_events").select("id, status, updated_at")
      .in("status", ["failed", "pending", "sending"]).order("created_at").limit(50);
    if (input.id) pick = pick.eq("id", input.id);
    const { data: rows, error } = await pick;
    if (error) throw error;
    let sent = 0, failed = 0;
    for (const row of rows ?? []) {
      if (row.status !== "failed" && new Date(row.updated_at).getTime() > stuckBefore) continue;
      (await deliverEmail(admin, row.id, [row.status])) ? sent++ : failed++;
    }
    return json({ ok: true, sent, failed });
  } catch (error) {
    console.error("registration-email failed:", error instanceof Error ? error.message : error);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
});
