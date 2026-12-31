// A nurse's own dashboard data. The caller is identified only by their verified Firebase ID token;
// the nurse record is the one whose account matches that token, never one named in the request.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { authenticate, isUuid } from "../_shared/caller.ts";
import { firebaseRecord, offeredPrice } from "../_shared/firebase.ts";
import { syncNurseAccess } from "../_shared/nurseAccess.ts";
import { takesEmergencies } from "../_shared/nurseAccessRule.ts";

const fee = z.number().int().min(0).max(1_000_000).nullable();
const list = z.array(z.string().max(80)).max(40);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const leave = z.array(
  z.object({ from: day, to: day, reason: z.string().trim().max(80) }).strict().refine((item) => item.from <= item.to),
).max(60);
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("get") }),
  z.object({
    action: z.literal("update"),
    patch: z.object({
      phone: z.string().min(5).max(20),
      area_of_service: z.string().max(200).nullable(),
      home_visit_radius: z.number().int().min(0).max(500).nullable(),
      services_offered: list,
      available_days: list,
      available_shifts: z.array(z.string().max(80)).max(60),
      slot_minutes: z.union([z.literal(30), z.literal(45), z.literal(60)]),
      leave_days: leave,
      emergency_available: z.boolean(),
      per_visit_fee: fee,
      per_hour_fee: fee,
      monthly_package_fee: fee,
      fee_negotiable: z.boolean(),
    }).partial().strict(),
  }),
  z.object({ action: z.literal("earn"), bookingId: z.string().uuid() }),
  z.object({
    action: z.literal("submitPayment"),
    amount: z.number().positive().max(10_000_000),
    paymentMethod: z.string().min(1).max(60),
    screenshotUrl: z.string().min(1).max(1000),
    transactionReference: z.string().max(120).optional(),
  }),
]);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const caller = await authenticate(req);
  if (!caller) return json({ error: "Please sign in again." }, 401);

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Invalid request.", fields: parsed.error.flatten() }, 400);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: nurse } = await admin.from("nurses").select("*").eq("firebase_uid", caller.uid).maybeSingle();
  if (!nurse) return json({ nurse: null });

  const input = parsed.data;
  try {
    if (input.action === "get") {
      // Opening the dashboard makes sure an approved, Live nurse can see and answer emergency requests.
      const access = syncNurseAccess(nurse).catch(() => false);
      const [wallet, transactions, payments, settings] = await Promise.all([
        admin.from("nurse_wallets").select("*").eq("nurse_id", nurse.id).maybeSingle(),
        admin.from("nurse_wallet_transactions").select("*").eq("nurse_id", nurse.id).order("created_at", { ascending: false }).limit(500),
        admin.from("nurse_commission_payments").select("*").eq("nurse_id", nurse.id).order("created_at", { ascending: false }).limit(200),
        admin.from("commission_settings").select("*").eq("is_active", true).maybeSingle(),
      ]);
      await access;
      return json({
        nurse,
        emergency_access: takesEmergencies(nurse),
        wallet: wallet.data ?? null,
        transactions: transactions.data ?? [],
        commissionPayments: payments.data ?? [],
        commissionSettings: settings.data ?? null,
      });
    }

    if (input.action === "update") {
      if (nurse.status === "suspended") return json({ error: "Your profile is suspended." }, 403);
      const { error } = await admin.from("nurses").update(input.patch).eq("id", nurse.id);
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    if (input.action === "earn") {
      if (nurse.status !== "approved") return json({ error: "Your profile is not approved yet." }, 403);
      const booking = await firebaseRecord(caller.token, "nurse_bookings", input.bookingId);
      // A visit is credited as soon as the nurse has accepted it (and at the latest when it is completed).
      if (!booking || !["confirmed", "completed"].includes(String(booking.status)) || booking.nurse_id !== nurse.id) {
        return json({ error: "No accepted visit found." }, 409);
      }
      const { error } = await admin.rpc("add_nurse_visit_earnings", {
        p_nurse_id: nurse.id,
        p_booking_type: "advance",
        p_booking_id: input.bookingId,
        p_patient_id: typeof booking.patient_id === "string" ? booking.patient_id : null,
        p_amount: offeredPrice(booking),
      });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    const { data: wallet } = await admin.from("nurse_wallets").select("id").eq("nurse_id", nurse.id).maybeSingle();
    if (!wallet) return json({ error: "Wallet not found." }, 404);
    const { error } = await admin.from("nurse_commission_payments").insert({
      nurse_id: nurse.id,
      wallet_id: wallet.id,
      amount: input.amount,
      payment_method: input.paymentMethod,
      screenshot_url: input.screenshotUrl,
      transaction_reference: input.transactionReference ?? null,
      status: "pending",
    });
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true });
  } catch (error) {
    console.error("nurse-self failed:", error instanceof Error ? error.message : error);
    return json({ error: "The request could not be completed." }, 500);
  }
});
