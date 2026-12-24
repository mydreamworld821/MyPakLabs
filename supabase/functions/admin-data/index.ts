// Staff data gateway: lets the admin and moderator panels reach Lovable Cloud data.
// The caller proves who they are with a Firebase ID token; only its signed admin or
// moderator claim opens the door, and policy.ts decides which data each may touch.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { authenticate, isUuid } from "../_shared/caller.ts";
import { checkQuery, checkRpc, type Call } from "./policy.ts";

const FIREBASE_PROJECT_ID = "mypaklabs-4e035";

const Body = z.union([
  z.object({
    table: z.string().regex(/^[a-z_]{1,64}$/),
    calls: z.array(z.tuple([z.string().max(32), z.array(z.unknown()).max(4)])).min(1).max(40),
  }),
  z.object({
    rpc: z.string().regex(/^[a-z_]{1,64}$/),
    args: z.record(z.unknown()).default({}),
  }),
]);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const refuse = (message: string, status: number) => json({ data: null, count: null, error: { message } }, status);

/** Reads one booking from Firebase with the caller's own token, so Firebase rules still apply. */
async function firebaseRecord(token: string, table: string, id: string): Promise<Record<string, string> | null> {
  const response = await fetch(
    `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/default/documents/${table}/${id}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!response.ok) return null;
  const fields = (await response.json())?.fields ?? {};
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(fields as Record<string, { stringValue?: string }>)) {
    if (typeof value?.stringValue === "string") out[key] = value.stringValue;
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return refuse("Method not allowed.", 405);

  const caller = await authenticate(req);
  if (!caller) return refuse("Please sign in again.", 401);
  if (!caller.isStaff) return refuse("Staff only.", 403);

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ data: null, count: null, error: { message: "Invalid request.", fields: parsed.error.flatten() } }, 400);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const pack = (result: { data: unknown; error: { message: string; code?: string; details?: string; hint?: string } | null; count?: number | null }) =>
    json({
      data: result.data ?? null,
      count: result.count ?? null,
      error: result.error
        ? { message: result.error.message, code: result.error.code, details: result.error.details, hint: result.error.hint }
        : null,
    });

  if ("rpc" in parsed.data) {
    const { rpc, args } = parsed.data;
    const denied = checkRpc(caller, rpc);
    if (denied) return refuse(denied, 403);

    // Scheduled nurse bookings live in Firebase: confirm the visit there, then credit it once.
    if (rpc === "add_nurse_earnings" && args.p_booking_type !== "emergency") {
      if (!isUuid(args.p_nurse_id) || !isUuid(args.p_booking_id)) return refuse("Invalid booking.", 400);
      const booking = await firebaseRecord(caller.token, "nurse_bookings", args.p_booking_id);
      if (!booking || booking.status !== "completed" || booking.nurse_id !== args.p_nurse_id) {
        return refuse("No completed visit found for this nurse.", 409);
      }
      return pack(await admin.rpc("add_nurse_earnings_verified", {
        p_nurse_id: args.p_nurse_id,
        p_booking_type: typeof args.p_booking_type === "string" ? args.p_booking_type.slice(0, 32) : "advance",
        p_booking_id: args.p_booking_id,
        p_patient_id: booking.patient_id ?? null,
      }));
    }
    return pack(await admin.rpc(rpc, args));
  }

  const { table, calls } = parsed.data;
  const denied = checkQuery(caller, table, calls as Call[]);
  if (denied) return refuse(denied, 403);

  try {
    // deno-lint-ignore no-explicit-any
    let query: any = admin.from(table);
    for (const [method, args] of calls) query = query[method](...args);
    return pack(await query);
  } catch (error) {
    console.error("admin-data query failed:", error);
    return refuse("The request could not be completed.", 400);
  }
});
