// Lab partners: applying to run a lab, the partner's own lab dashboard, and the admin review.
// The caller is identified only by the verified Firebase ID token. A partner's lab is the one in
// their approved application, never one named in the request.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { authenticate } from "../_shared/caller.ts";
import { ownsPicture } from "../_shared/ownedFiles.ts";
import { adminRecipients, fingerprint, queueAndSend, type EmailEvent } from "../_shared/registration-emails/outbox.ts";
import { discountedPrice } from "./pricing.ts";
import { mergeTest, uniqueRows } from "./bulkTests.ts";

const text = (max: number) => z.string().trim().min(1).max(max);
const optional = (max: number) => z.string().trim().max(max).nullish().transform((value) => value || null);
const percent = (max: number) => z.number().min(0).max(max);
const money = z.number().min(0).max(10_000_000);
const PICTURES = "lab-partner-images";

const Branch = z.object({
  id: text(60), city: text(80), name: text(120), address: z.string().trim().max(400).default(""),
  phone: z.string().trim().max(40).default(""), email: z.string().trim().max(254).optional(),
  google_maps_url: z.union([z.string().trim().url().max(500).regex(/^https:\/\//), z.literal("")]).optional(),
  timing: z.string().trim().max(120).optional(),
}).strict();

const ClockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("status") }),
  z.object({
    action: z.literal("apply"),
    data: z.object({
      applicant_name: text(120), phone: z.string().trim().min(5).max(20), designation: optional(80),
      kind: z.enum(["existing", "new"]), lab_id: z.string().uuid().nullish(),
      lab_name: optional(200), city: text(80), address: optional(400),
      patient_discount_percentage: percent(90).int(), share_percentage: percent(90),
      mou_signed_name: text(120), mou_accepted: z.literal(true),
    }).strict(),
  }),
  z.object({ action: z.literal("get") }),
  z.object({
    action: z.literal("updateLab"),
    patch: z.object({
      description: optional(4000), logo_url: optional(1000), cover_image_url: optional(1000),
      opening_time: optional(20), closing_time: optional(20), contact_phone: optional(40), contact_email: optional(254),
      discount_percentage: percent(90).int(), branches: z.array(Branch).max(200),
      // Home sample collection: on or off, the charge (may be zero) and when the lab's team goes out.
      home_collection_enabled: z.boolean(), home_collection_charge: z.number().min(0).max(100_000),
      home_collection_days: z.array(z.enum(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"])).max(7),
      home_collection_start: ClockTime, home_collection_end: ClockTime,
      home_collection_slot_minutes: z.union([z.literal(30), z.literal(45), z.literal(60), z.literal(90), z.literal(120)]),
    }).partial().strict(),
  }),
  z.object({ action: z.literal("searchTests"), query: z.string().trim().min(2).max(80) }),
  z.object({
    action: z.literal("saveTest"),
    test: z.object({
      id: z.string().uuid().optional(), test_id: z.string().uuid().optional(), name: text(200).optional(),
      category: optional(80), price: money.positive(), discount_percentage: percent(100).default(0),
      is_available: z.boolean().default(true),
    }).strict(),
  }),
  z.object({ action: z.literal("deleteTest"), id: z.string().uuid() }),
  z.object({
    action: z.literal("importTests"),
    rows: z.array(z.object({
      name: text(200), price: money.nullable().default(null), discount: percent(100).nullable().default(null),
    }).strict()).min(1).max(1000),
  }),
  z.object({
    action: z.literal("savePackage"),
    pkg: z.object({
      id: z.string().uuid().optional(), name: text(200), description: optional(2000),
      original_price: money.positive(), discount_percentage: percent(100).default(0),
      tests_included: z.array(z.object({ name: text(200), details: z.string().trim().max(300).optional() }).strict()).max(200),
      is_active: z.boolean().default(true),
    }).strict(),
  }),
  z.object({ action: z.literal("deletePackage"), id: z.string().uuid() }),
  // Admin only.
  z.object({ action: z.literal("applications") }),
  z.object({
    action: z.literal("review"),
    id: z.string().uuid(),
    decision: z.enum(["approve", "reject", "terms"]),
    share_percentage: percent(90).optional(),
    patient_discount_percentage: percent(90).int().optional(),
    notes: z.string().trim().max(1000).optional(),
  }),
]);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const slugify = (name: string) =>
  name.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") || "item";

// deno-lint-ignore no-explicit-any
type Admin = any;

/** A slug no other record in `table` uses yet. */
async function freeSlug(admin: Admin, table: string, name: string): Promise<string> {
  const base = slugify(name).slice(0, 80);
  for (let attempt = 0; attempt < 30; attempt++) {
    const slug = attempt === 0 ? base : `${base}-${attempt + 1}`;
    const { data } = await admin.from(table).select("id").eq("slug", slug).maybeSingle();
    if (!data) return slug;
  }
  return `${base}-${crypto.randomUUID().slice(0, 8)}`;
}

/** Every priced test of a lab, read page by page so long price lists arrive complete. */
async function labTests(admin: Admin, labId: string) {
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; from < 20_000; from += 1000) {
    const { data, error } = await admin.from("lab_tests")
      .select("id, test_id, price, discounted_price, is_available, tests(name, category)")
      .eq("lab_id", labId).order("id").range(from, from + 999);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  return rows.map((row) => {
    const test = row.tests as { name?: string; category?: string | null } | null;
    return {
      id: row.id, test_id: row.test_id, name: test?.name ?? "Test", category: test?.category ?? null,
      price: Number(row.price) || 0, discounted_price: row.discounted_price == null ? null : Number(row.discounted_price),
      is_available: row.is_available !== false,
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const caller = await authenticate(req);
  if (!caller) return json({ error: "Please sign in again." }, 401);

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const detail = parsed.error.issues[0]?.path.filter((part) => !["data", "patch", "test", "pkg"].includes(String(part))).join(" ");
    return json({ error: `Please check the form${detail ? `: ${detail}` : ""}.`, fields: parsed.error.flatten() }, 400);
  }
  const input = parsed.data;
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    // ---------- Admin review ----------
    if (input.action === "applications" || input.action === "review") {
      if (!caller.isAdmin) return json({ error: "Only an admin can do this." }, 403);
      if (input.action === "applications") {
        const { data, error } = await admin.from("lab_partner_applications")
          .select("*, labs(id, name, slug, is_active)").order("created_at", { ascending: false }).limit(1000);
        if (error) throw error;
        return json({ applications: data ?? [] });
      }

      const { data: application } = await admin.from("lab_partner_applications").select("*").eq("id", input.id).maybeSingle();
      if (!application) return json({ error: "Application not found." }, 404);
      const terms: Record<string, unknown> = {};
      if (input.share_percentage !== undefined) terms.share_percentage = input.share_percentage;
      if (input.patient_discount_percentage !== undefined) terms.patient_discount_percentage = input.patient_discount_percentage;
      if (input.notes !== undefined) terms.admin_notes = input.notes || null;

      // The applicant is told every answer: approved, rejected, or changed details and remarks.
      const share = input.share_percentage ?? application.share_percentage;
      const discount = input.patient_discount_percentage ?? application.patient_discount_percentage;
      const remarks = input.notes !== undefined ? input.notes : (application.admin_notes ?? "");
      const tell = (status: string, update: boolean) => queueAndSend(admin, [{
        key: `lab_decision:${application.id}:${status}:${fingerprint(`${remarks}|${share}|${discount}`)}:${Math.floor(Date.now() / 60000)}`,
        type: "lab_decision", template: "provider-decision", audience: "user", recipients: [application.email ?? ""],
        payload: {
          role: "Lab Partner", name: application.lab_name, greeting: application.applicant_name, status, notes: remarks, update,
          path: "/lab-dashboard", status_path: "/join-as-lab",
          details: [["Patient discount", `${discount}%`], ["MyPakLabs share", `${share}%`]],
        },
      }]);

      if (input.decision === "terms") {
        const { error } = await admin.from("lab_partner_applications").update(terms).eq("id", application.id);
        if (error) throw error;
        const changed = (remarks || "") !== (application.admin_notes ?? "")
          || Number(share) !== Number(application.share_percentage) || Number(discount) !== Number(application.patient_discount_percentage);
        if (changed) await tell(application.status, true);
        return json({ ok: true, status: application.status, lab_id: application.lab_id, firebase_uid: application.firebase_uid });
      }

      if (input.decision === "reject") {
        const { error } = await admin.from("lab_partner_applications")
          .update({ ...terms, status: "rejected", reviewed_at: new Date().toISOString() }).eq("id", application.id);
        if (error) throw error;
        await tell("rejected", false);
        return json({ ok: true, status: "rejected", lab_id: application.lab_id, firebase_uid: application.firebase_uid });
      }

      if (application.status === "approved") {
        return json({ ok: true, status: "approved", lab_id: application.lab_id, firebase_uid: application.firebase_uid });
      }
      let labId: string | null = application.lab_id;
      if (labId) {
        const { data: lab } = await admin.from("labs").select("id").eq("id", labId).maybeSingle();
        if (!lab) labId = null;
        else {
          const { data: taken } = await admin.from("lab_partner_applications").select("id")
            .eq("lab_id", labId).eq("status", "approved").neq("id", application.id).maybeSingle();
          if (taken) return json({ error: "This lab already has an approved partner." }, 409);
        }
      }
      if (!labId && application.kind === "existing") return json({ error: "The chosen lab no longer exists." }, 409);
      if (!labId) {
        // A new lab starts with the details from the application; the partner completes it afterwards.
        const discount = input.patient_discount_percentage ?? application.patient_discount_percentage;
        const { data: created, error } = await admin.from("labs").insert({
          name: application.lab_name,
          slug: await freeSlug(admin, "labs", application.lab_name),
          discount_percentage: discount,
          cities: [application.city],
          branches: [{
            id: `branch_${Date.now()}`, city: application.city, name: "Main Branch",
            address: application.address ?? "", phone: application.phone,
          }],
          contact_phone: application.phone,
          contact_email: application.email,
          is_active: true,
        }).select("id").single();
        if (error) throw error;
        labId = created.id;
      }
      const { error } = await admin.from("lab_partner_applications")
        .update({ ...terms, status: "approved", lab_id: labId, reviewed_at: new Date().toISOString() }).eq("id", application.id);
      if (error) {
        if (error.code === "23505") return json({ error: "This lab or this account already has an approved partner." }, 409);
        throw error;
      }
      await tell("approved", false);
      return json({ ok: true, status: "approved", lab_id: labId, firebase_uid: application.firebase_uid });
    }

    // ---------- The caller's own application ----------
    const { data: mine, error: mineError } = await admin.from("lab_partner_applications").select("*")
      .eq("firebase_uid", caller.uid).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (mineError) throw mineError;

    if (input.action === "status") {
      const { data: owned } = await admin.from("lab_partner_applications").select("lab_id")
        .eq("status", "approved").not("lab_id", "is", null).limit(2000);
      return json({ application: mine ?? null, claimedLabIds: (owned ?? []).map((row: { lab_id: string }) => row.lab_id) });
    }

    if (input.action === "apply") {
      if (mine && mine.status !== "rejected") {
        return json({ error: `You have already applied. Your application is ${mine.status}.`, status: mine.status }, 409);
      }
      const data = input.data;
      let labName = data.lab_name;
      let labId: string | null = null;
      if (data.kind === "existing") {
        if (!data.lab_id) return json({ error: "Please choose your lab from the list." }, 400);
        const { data: lab } = await admin.from("labs").select("id, name").eq("id", data.lab_id).maybeSingle();
        if (!lab) return json({ error: "Please choose your lab from the list." }, 400);
        const { data: taken } = await admin.from("lab_partner_applications").select("id")
          .eq("lab_id", lab.id).eq("status", "approved").maybeSingle();
        if (taken) return json({ error: "This lab already has a partner account. Please contact support." }, 409);
        labId = lab.id;
        labName = lab.name;
      } else if (!labName) {
        return json({ error: "Please enter your lab's name." }, 400);
      }
      const now = new Date().toISOString();
      const { data: saved, error } = await admin.from("lab_partner_applications").insert({
        firebase_uid: caller.uid, email: caller.email, applicant_name: data.applicant_name, phone: data.phone,
        designation: data.designation, kind: data.kind, lab_id: labId, lab_name: labName, city: data.city,
        address: data.address, patient_discount_percentage: data.patient_discount_percentage,
        share_percentage: data.share_percentage, mou_signed_name: data.mou_signed_name, mou_accepted_at: now,
        status: "pending",
      }).select("*").single();
      if (error) {
        if (error.code === "23505") return json({ error: "You have already applied." }, 409);
        throw error;
      }
      try {
        const details = {
          lab_name: labName, kind: data.kind, applicant_name: data.applicant_name, designation: data.designation,
          city: data.city, address: data.address, patient_discount_percentage: data.patient_discount_percentage,
          share_percentage: data.share_percentage, mou_signed_name: data.mou_signed_name, phone: data.phone,
          email: caller.email, application_id: saved.id, submitted_at: now,
        };
        const events: EmailEvent[] = [{
          key: `lab_application:${saved.id}:admin`, type: "lab_application", template: "lab-application",
          audience: "admin", recipients: adminRecipients(), payload: details,
        }];
        if (caller.email) {
          events.push({
            key: `lab_application:${saved.id}:applicant`, type: "lab_application", template: "lab-application",
            audience: "user", recipients: [caller.email], payload: details,
          });
        }
        await queueAndSend(admin, events);
      } catch (mailError) {
        console.error("Lab application emails were not queued:", mailError instanceof Error ? mailError.message : mailError);
      }
      return json({ ok: true, application: saved });
    }

    // ---------- The partner's own lab ----------
    if (!mine || mine.status !== "approved" || !mine.lab_id) return json({ application: mine ?? null, lab: null });
    const labId: string = mine.lab_id;

    if (input.action === "get") {
      const [lab, packages, tests] = await Promise.all([
        admin.from("labs").select("*").eq("id", labId).maybeSingle(),
        admin.from("health_packages").select("*").eq("lab_id", labId).order("created_at", { ascending: false }).limit(1000),
        labTests(admin, labId),
      ]);
      return json({ application: mine, lab: lab.data ?? null, packages: packages.data ?? [], tests });
    }

    if (input.action === "updateLab") {
      const patch: Record<string, unknown> = { ...input.patch };
      for (const field of ["logo_url", "cover_image_url"]) {
        if (patch[field] && !ownsPicture(caller.uid, PICTURES, patch[field])) {
          // A picture the lab already had may stay; a new one must be the partner's own upload.
          const { data: current } = await admin.from("labs").select(field).eq("id", labId).maybeSingle();
          if (current?.[field] !== patch[field]) return json({ error: "Please upload the picture again." }, 400);
        }
      }
      if (input.patch.branches) patch.cities = [...new Set(input.patch.branches.map((branch) => branch.city))];
      const collection = input.patch;
      if (collection.home_collection_start !== undefined || collection.home_collection_end !== undefined) {
        if (!collection.home_collection_start || !collection.home_collection_end
          || collection.home_collection_start >= collection.home_collection_end) {
          return json({ error: "The last collection time must be after the first one." }, 400);
        }
      }
      if (collection.home_collection_enabled && collection.home_collection_days && !collection.home_collection_days.length) {
        return json({ error: "Choose at least one day for home sample collection." }, 400);
      }
      if (collection.home_collection_days) patch.home_collection_days = [...new Set(collection.home_collection_days)];
      const { error } = await admin.from("labs").update(patch).eq("id", labId);
      if (error) throw error;
      return json({ ok: true });
    }

    if (input.action === "searchTests") {
      const words = input.query.replace(/[%_,()\\*]/g, " ").trim();
      if (words.length < 2) return json({ tests: [] });
      const { data } = await admin.from("tests").select("id, name, category").eq("is_active", true)
        .ilike("name", `%${words}%`).order("name").limit(20);
      return json({ tests: data ?? [] });
    }

    if (input.action === "saveTest") {
      const test = input.test;
      const prices = {
        price: test.price,
        discounted_price: test.discount_percentage > 0 ? discountedPrice(test.price, test.discount_percentage) : null,
        is_available: test.is_available,
      };
      if (test.id) {
        const { data, error } = await admin.from("lab_tests").update(prices).eq("id", test.id).eq("lab_id", labId).select("id");
        if (error) throw error;
        if (!data?.length) return json({ error: "Test not found in your lab." }, 404);
        return json({ ok: true });
      }
      let testId = test.test_id ?? null;
      if (testId) {
        const { data } = await admin.from("tests").select("id").eq("id", testId).maybeSingle();
        if (!data) testId = null;
      }
      if (!testId) {
        if (!test.name) return json({ error: "Please enter the test name." }, 400);
        const exact = test.name.replace(/[\\%_]/g, (ch) => `\\${ch}`);
        const { data: found } = await admin.from("tests").select("id").ilike("name", exact).limit(1);
        if (found?.length) testId = found[0].id;
        else {
          const { data: created, error } = await admin.from("tests").insert({
            name: test.name, slug: await freeSlug(admin, "tests", test.name), category: test.category, is_active: true,
          }).select("id").single();
          if (error) throw error;
          testId = created.id;
        }
      }
      const { error } = await admin.from("lab_tests")
        .upsert({ lab_id: labId, test_id: testId, ...prices }, { onConflict: "lab_id,test_id" });
      if (error) throw error;
      return json({ ok: true });
    }

    if (input.action === "importTests") {
      const rows = uniqueRows(input.rows);
      // The whole MyPakLabs test list, so names already known are reused instead of repeated.
      const known = new Map<string, string>();
      const slugs = new Set<string>();
      for (let from = 0; from < 100_000; from += 1000) {
        const { data, error } = await admin.from("tests").select("id, name, slug").order("id").range(from, from + 999);
        if (error) throw error;
        for (const item of data ?? []) {
          known.set(String(item.name).replace(/\s+/g, " ").trim().toLowerCase(), item.id);
          slugs.add(item.slug);
        }
        if ((data ?? []).length < 1000) break;
      }
      const fresh = rows.filter((row) => !known.has(row.name.toLowerCase())).map((row) => {
        const base = slugify(row.name).slice(0, 80);
        let slug = base;
        for (let n = 2; slugs.has(slug); n++) slug = `${base}-${n}`;
        slugs.add(slug);
        return { name: row.name, slug, is_active: true };
      });
      for (let from = 0; from < fresh.length; from += 500) {
        const { data, error } = await admin.from("tests").insert(fresh.slice(from, from + 500)).select("id, name");
        if (error) throw error;
        for (const item of data ?? []) known.set(String(item.name).toLowerCase(), item.id);
      }

      const current = new Map((await labTests(admin, labId)).map((test) => [test.test_id as string, test]));
      let added = 0, updated = 0;
      const save = rows.flatMap((row) => {
        const testId = known.get(row.name.toLowerCase());
        if (!testId) return [];
        const existing = current.get(testId) ?? null;
        existing ? updated++ : added++;
        return [{ lab_id: labId, test_id: testId, ...mergeTest(existing, row) }];
      });
      for (let from = 0; from < save.length; from += 500) {
        const { error } = await admin.from("lab_tests").upsert(save.slice(from, from + 500), { onConflict: "lab_id,test_id" });
        if (error) throw error;
      }
      return json({ ok: true, added, updated, total: save.length });
    }

    if (input.action === "deleteTest") {
      const { error } = await admin.from("lab_tests").delete().eq("id", input.id).eq("lab_id", labId);
      if (error) throw error;
      return json({ ok: true });
    }

    if (input.action === "savePackage") {
      const { id, ...pkg } = input.pkg;
      const row = { ...pkg, discounted_price: discountedPrice(pkg.original_price, pkg.discount_percentage) };
      if (id) {
        const { data, error } = await admin.from("health_packages").update(row).eq("id", id).eq("lab_id", labId).select("id");
        if (error) throw error;
        if (!data?.length) return json({ error: "Package not found in your lab." }, 404);
      } else {
        const { error } = await admin.from("health_packages").insert({ ...row, lab_id: labId });
        if (error) throw error;
      }
      return json({ ok: true });
    }

    // deletePackage
    const { error } = await admin.from("health_packages").delete().eq("id", input.id).eq("lab_id", labId);
    if (error) throw error;
    return json({ ok: true });
  } catch (error) {
    console.error("lab-partner failed:", error instanceof Error ? error.message : error);
    return json({ error: "The request could not be completed. Please try again." }, 500);
  }
});
