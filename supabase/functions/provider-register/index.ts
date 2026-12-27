// Saves a doctor, nurse or pharmacy application for the signed-in account.
// The owner is always the account of the verified Firebase ID token, never one named in the request,
// and every application starts as "pending" for staff to review.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { authenticate, isUuid } from "../_shared/caller.ts";
import { ownsDocument, ownsPicture } from "../_shared/ownedFiles.ts";
import { adminRecipients, queueAndSend, type EmailEvent } from "../_shared/registration-emails/outbox.ts";

const text = (max: number) => z.string().trim().min(1).max(max);
const optional = (max: number) => z.string().trim().max(max).nullish().transform((value) => value || null);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const optionalDate = z.union([date, z.literal(""), z.null()]).optional().transform((value) => value || null);
const money = z.number().int().min(0).max(1_000_000);
const optionalMoney = money.nullish().transform((value) => value ?? null);
const list = (max = 60) => z.array(z.string().trim().min(1).max(120)).max(max).default([]);
const file = z.string().max(1000).nullish().transform((value) => value || null);
const hospitals = z.array(z.object({
  hospital_id: z.string().uuid(),
  department: optional(120),
  is_current: z.boolean().default(true),
})).max(20).default([]);

const Doctor = z.object({
  full_name: text(120), gender: text(20), date_of_birth: date, photo_url: file,
  specialization_id: z.string().uuid(), sub_specialty: optional(120), qualification: text(200),
  experience_years: z.number().int().min(0).max(80), pmc_number: text(60), registration_council: optional(60),
  hospital_name: optional(200), clinic_name: text(200), clinic_address: optional(400), city: text(80),
  consultation_type: z.enum(["physical", "online", "both"]), consultation_fee: money, followup_fee: optionalMoney,
  available_days: list(7), available_time_start: optional(20), available_time_end: optional(20),
  appointment_duration: z.number().int().min(5).max(240), emergency_available: z.boolean().default(false),
  phone: text(20), email: optional(254), whatsapp_number: optional(20),
  video_consultation: z.boolean().default(false), preferred_platform: optional(60), online_consultation_fee: optionalMoney,
  degree_certificate_url: z.string().max(300), pmc_certificate_url: z.string().max(300), cnic_url: z.string().max(300),
  bio: optional(2000), areas_of_expertise: list(), services_offered: list(), languages_spoken: list(20),
  terms_accepted: z.literal(true), privacy_accepted: z.literal(true),
}).strict();

const Nurse = z.object({
  full_name: text(120), cnic: optional(20), gender: text(20), date_of_birth: date, photo_url: file,
  phone: text(20), whatsapp_number: optional(20), email: optional(254), city: text(80),
  area_of_service: optional(200), home_visit_radius: z.number().int().min(0).max(500).default(10),
  qualification: text(200), institute_name: optional(200),
  year_of_completion: z.number().int().min(1950).max(2100).nullish().transform((value) => value ?? null),
  pnc_number: text(60), pnc_expiry_date: optionalDate, degree_certificate_url: file, pnc_card_url: file,
  experience_years: z.number().int().min(0).max(80), current_employment: optional(200),
  previous_workplaces: list(), department_experience: list(), services_offered: list().refine((items) => items.length > 0),
  available_days: list(7), available_shifts: list(), emergency_available: z.boolean().default(false),
  per_visit_fee: money, per_hour_fee: optionalMoney, monthly_package_fee: optionalMoney,
  fee_negotiable: z.boolean().default(false), certifications: list(), languages_spoken: list(20),
  terms_accepted: z.literal(true), background_check_consent: z.literal(true), ethics_accepted: z.literal(true),
}).strict();

const Pharmacy = z.object({
  name: text(200), owner_name: text(120), license_number: text(80), cnic: optional(20),
  phone: text(20), email: optional(254), city: text(80), area: text(120), full_address: text(400),
  location_lat: z.number().min(-90).max(90), location_lng: z.number().min(-180).max(180),
  google_maps_url: z.union([z.string().trim().url().max(500).regex(/^https:\/\//), z.literal(""), z.null()])
    .optional().transform((value) => value || null),
  logo_url: file, cover_image_url: file,
  delivery_available: z.boolean().default(false), is_24_hours: z.boolean().default(false),
  opening_time: optional(20), closing_time: optional(20),
}).strict();

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("status") }),
  z.object({ action: z.literal("doctor"), data: Doctor, hospitals }),
  z.object({ action: z.literal("nurse"), data: Nurse, hospitals }),
  z.object({ action: z.literal("pharmacy"), data: Pharmacy }),
]);

// Only these application details are copied into the emails; documents and ID numbers are left out.
const EMAIL_FIELDS = new Set([
  "full_name", "qualification", "experience_years", "pmc_number", "pnc_number", "clinic_name", "city", "consultation_type",
  "consultation_fee", "phone", "services_offered", "area_of_service", "per_visit_fee", "emergency_available",
  "name", "owner_name", "license_number", "area", "full_address", "delivery_available", "is_24_hours",
]);

const TABLE = { doctor: "doctors", nurse: "nurses", pharmacy: "medical_stores" } as const;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const caller = await authenticate(req);
  if (!caller) return json({ error: "Please sign in again." }, 401);

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const fields = Object.keys(parsed.error.flatten((issue) => issue.message).fieldErrors);
    const detail = parsed.error.issues[0]?.path.filter((part) => part !== "data").join(" ");
    return json({ error: `Please check the form${detail ? `: ${detail}` : ""}.`, fields }, 400);
  }
  const input = parsed.data;

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const mine = (table: string) =>
    admin.from(table).select("id, status").eq("firebase_uid", caller.uid).maybeSingle();

  try {
    if (input.action === "status") {
      const [doctor, nurse, pharmacy] = await Promise.all([mine("doctors"), mine("nurses"), mine("medical_stores")]);
      return json({
        doctor: doctor.data?.status ?? null,
        nurse: nurse.data?.status ?? null,
        pharmacy: pharmacy.data?.status ?? null,
      });
    }

    const table = TABLE[input.action];
    const existing = await mine(table);
    if (existing.error) throw existing.error;
    if (existing.data) {
      return json({ error: `You have already applied. Your application is ${existing.data.status}.`, status: existing.data.status }, 409);
    }

    // Attached files must be the applicant's own uploads.
    const data = input.data as Record<string, unknown>;
    const pictures: Record<string, string[]> = {
      doctor: ["photo_url"], nurse: ["photo_url"], pharmacy: ["logo_url", "cover_image_url"],
    };
    const pictureFolder = { doctor: "doctor-photos", nurse: "nurse-photos", pharmacy: "pharmacy-images" }[input.action];
    const documents: Record<string, string[]> = {
      doctor: ["degree_certificate_url", "pmc_certificate_url", "cnic_url"],
      nurse: ["degree_certificate_url", "pnc_card_url"],
      pharmacy: [],
    };
    for (const field of pictures[input.action]) {
      if (data[field] && !ownsPicture(caller.uid, pictureFolder, data[field])) {
        return json({ error: "Please upload the picture again." }, 400);
      }
    }
    for (const field of documents[input.action]) {
      if (data[field] && !ownsDocument(caller.uid, data[field])) {
        return json({ error: "Please upload the document again." }, 400);
      }
    }
    if (input.action === "nurse" && !data.degree_certificate_url && !data.pnc_card_url) {
      return json({ error: "Please upload at least one document (Diploma/Degree or PNC Card)." }, 400);
    }

    // Accounts moved from the old sign-in keep their old link too; new Google accounts have none.
    const legacy = isUuid(caller.uid) && !(await admin.auth.admin.getUserById(caller.uid)).error ? caller.uid : null;
    const row: Record<string, unknown> = {
      ...data,
      email: caller.email ?? data.email ?? null,
      user_id: legacy,
      firebase_uid: caller.uid,
      status: "pending",
    };
    if (input.action === "pharmacy" && data.is_24_hours) {
      row.opening_time = "12:00 AM";
      row.closing_time = "11:59 PM";
    }

    const { data: saved, error } = await admin.from(table).insert(row).select("id").single();
    if (error) {
      if (error.code === "23505") {
        const message = /pmc_number/.test(error.message)
          ? "This PMC number is already registered."
          : "You have already applied.";
        return json({ error: message }, 409);
      }
      if (error.code === "23503") return json({ error: "Please choose a specialization from the list." }, 400);
      throw error;
    }

    if (input.action !== "pharmacy" && input.hospitals.length) {
      const key = input.action === "doctor" ? "doctor_id" : "nurse_id";
      const links = [...new Map(input.hospitals.map((item) => [item.hospital_id, item])).values()]
        .map((item) => ({ ...item, [key]: saved.id }));
      const linked = await admin.from(input.action === "doctor" ? "hospital_doctors" : "nurse_hospitals").insert(links);
      if (linked.error) console.error("Hospital links were not saved:", linked.error.message);
    }
    // Application emails (one to the admin, one to the applicant). Saved once per application
    // and sent after the reply, so an email problem can never fail the application.
    try {
      const template = `${input.action}-application` as const;
      const details: Record<string, unknown> = {
        ...Object.fromEntries(Object.entries(data).filter(([key]) => EMAIL_FIELDS.has(key))),
        email: row.email, application_id: saved.id, submitted_at: new Date().toISOString(),
      };
      if (input.action === "doctor") {
        const found = await admin.from("doctor_specializations").select("name").eq("id", data.specialization_id).maybeSingle();
        details.specialization = found.data?.name ?? null;
      }
      const events: EmailEvent[] = [{
        key: `${input.action}_application:${saved.id}:admin`, type: `${input.action}_application`, template,
        audience: "admin", recipients: adminRecipients(), payload: details,
      }];
      if (typeof row.email === "string" && row.email) {
        events.push({
          key: `${input.action}_application:${saved.id}:applicant`, type: `${input.action}_application`, template,
          audience: "user", recipients: [row.email], payload: details,
        });
      }
      await queueAndSend(admin, events);
    } catch (mailError) {
      console.error("Application emails were not queued:", mailError instanceof Error ? mailError.message : mailError);
    }
    return json({ ok: true, id: saved.id, status: "pending" });
  } catch (error) {
    console.error("provider-register failed:", error instanceof Error ? error.message : error);
    return json({ error: "Your application could not be saved. Please try again." }, 500);
  }
});
