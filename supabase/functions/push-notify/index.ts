// Push notifications for the signed-in Firebase user:
//  - register / unregister: remembers which devices belong to the verified account
//  - booking: tells the other people on a booking that it was made or changed
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { authenticate, isUuid } from "../_shared/caller.ts";
import { firebaseRecord } from "../_shared/firebase.ts";
import { sendToUsers } from "../_shared/push.ts";
import { syncAllNurseAccess } from "../_shared/nurseAccess.ts";
import { EMERGENCY_EVENTS, emergencyAlert, emergencyAudience } from "./emergency.ts";
import { labOrderEmails } from "./orderEmails.ts";
import { BOOKING_TABLES, bookingAlert, bookingRecipients, type BookingTable, type Recipient } from "./content.ts";

const Token = z.string().min(20).max(4096);
const BodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("register"),
    token: Token,
    deviceType: z.enum(["web", "mobile", "android", "ios"]).optional(),
  }),
  z.object({ action: z.literal("unregister"), token: Token }),
  z.object({
    action: z.literal("booking"),
    table: z.enum(BOOKING_TABLES),
    ids: z.array(z.string().regex(/^[A-Za-z0-9_-]{1,64}$/)).min(1).max(7),
    event: z.enum(["created", "updated"]),
  }),
  z.object({
    action: z.literal("emergency"),
    id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
    event: z.enum(EMERGENCY_EVENTS),
    offerId: z.string().regex(/^[A-Za-z0-9_-]{1,140}$/).optional(),
  }),
]);

const json = (status: number, payload: unknown) =>
  new Response(JSON.stringify(payload), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const text = (value: unknown): string | null => (typeof value === "string" && value ? value : null);

// deno-lint-ignore no-explicit-any
async function providerAccount(admin: any, table: BookingTable, booking: Record<string, string | number>) {
  if (table === "nurse_bookings") {
    const direct = text(booking.nurse_user_id);
    if (direct) return direct;
    if (!isUuid(booking.nurse_id)) return null;
    return text((await admin.from("nurses").select("firebase_uid").eq("id", booking.nurse_id).maybeSingle()).data?.firebase_uid);
  }
  if (table === "appointments" && isUuid(booking.doctor_id)) {
    return text((await admin.from("doctors").select("firebase_uid").eq("id", booking.doctor_id).maybeSingle()).data?.firebase_uid);
  }
  if (table === "medicine_orders" && isUuid(booking.store_id)) {
    return text((await admin.from("medical_stores").select("firebase_uid").eq("id", booking.store_id).maybeSingle()).data?.firebase_uid);
  }
  if (table === "orders" && isUuid(booking.lab_id)) {
    // The lab's approved partner account, when the lab has one.
    return text((await admin.from("lab_partner_applications").select("firebase_uid")
      .eq("lab_id", booking.lab_id).eq("status", "approved").maybeSingle()).data?.firebase_uid);
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const caller = await authenticate(req);
    if (!caller) return json(401, { error: "Unauthorized" });

    const parsed = BodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json(400, { error: parsed.error.flatten().fieldErrors });
    const body = parsed.data;

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    if (body.action === "register") {
      // A device belongs to whoever signed in on it last.
      const { error } = await admin.from("fcm_tokens").upsert({
        user_id: caller.uid,
        token: body.token,
        device_type: body.deviceType ?? "web",
        is_active: true,
        updated_at: new Date().toISOString(),
      }, { onConflict: "token" });
      if (error) {
        console.error("Saving device failed:", error);
        return json(500, { error: "The device could not be saved" });
      }
      return json(200, { success: true });
    }

    if (body.action === "unregister") {
      const { error } = await admin.from("fcm_tokens").delete().eq("token", body.token).eq("user_id", caller.uid);
      if (error) return json(500, { error: "The device could not be removed" });
      return json(200, { success: true });
    }

    if (body.action === "emergency") {
      // The request is read with the caller's own token, so only someone allowed to see it can announce it.
      const request = await firebaseRecord(caller.token, "emergency_nursing_requests", body.id);
      if (!request) return json(404, { error: "Request not found" });
      const audience = emergencyAudience({
        event: body.event,
        callerUid: caller.uid,
        patientUid: text(request.patient_id),
        acceptedNurseUid: text(request.accepted_nurse_user_id),
        status: text(request.status),
      });
      if (!audience) return json(403, { error: "Forbidden" });

      let userIds: string[] = [];
      if (audience === "nurses") {
        // Every approved nurse the admin has left Live; their access is repaired first so each can answer.
        await syncAllNurseAccess(admin).catch((error) => console.error("Nurse access sync failed:", error));
        const { data } = await admin.from("nurses").select("firebase_uid")
          .eq("status", "approved").or("is_active.is.null,is_active.eq.true").not("firebase_uid", "is", null).order("id").limit(1000);
        userIds = (data ?? []).map((row: { firebase_uid: string }) => row.firebase_uid);
      } else if (audience === "patient") {
        // A nurse may only announce an offer they really sent on this request.
        if (body.event === "offer") {
          const { data: nurse } = await admin.from("nurses").select("id").eq("firebase_uid", caller.uid).maybeSingle();
          const offer = nurse ? await firebaseRecord(caller.token, "nurse_offers", `${body.id}_${nurse.id}`) : null;
          if (!offer || text(offer.nurse_user_id) !== caller.uid) return json(403, { error: "Forbidden" });
        }
        userIds = [text(request.patient_id) ?? ""];
      } else if (body.event === "counter") {
        const offer = body.offerId ? await firebaseRecord(caller.token, "nurse_offers", body.offerId) : null;
        if (!offer || text(offer.request_id) !== body.id) return json(404, { error: "Offer not found" });
        userIds = [text(offer.nurse_user_id) ?? ""];
      } else {
        userIds = [text(request.accepted_nurse_user_id) ?? ""];
      }
      userIds = userIds.filter((uid) => uid && uid !== caller.uid);

      const result = await sendToUsers(admin, userIds, emergencyAlert({
        event: body.event,
        audience,
        id: body.id,
        status: text(request.status),
        urgency: text(request.urgency),
      }), { ttlSeconds: 600 });
      return json(200, {
        success: true, recipients: userIds.length, sentCount: result.sentCount,
        ...(result.firstFailure ? { firstFailure: result.firstFailure } : {}),
      });
    }

    // The booking is read with the caller's own token, so only someone allowed to see it can announce it.
    const booking = await firebaseRecord(caller.token, body.table, body.ids[0]);
    if (!booking) return json(404, { error: "Booking not found" });
    // Lab bookings also go out by email: the request to the lab and the patient, the confirmation to the patient.
    if (body.table === "orders") await labOrderEmails(admin, caller, body.ids[0], body.event);

    const staff = body.event === "created"
      ? ((await admin.from("user_roles").select("user_id, role").in("role", ["admin", "moderator"])).data ?? [])
      : [];
    const recipients = bookingRecipients({
      callerUid: caller.uid,
      patientUid: text(booking.patient_id) ?? text(booking.user_id),
      providerUid: await providerAccount(admin, body.table, booking),
      staff,
    });

    const byRole = new Map<Recipient, string[]>();
    for (const [uid, role] of recipients) byRole.set(role, [...(byRole.get(role) ?? []), uid]);

    let sentCount = 0;
    let firstFailure: { status: number; details: string } | undefined;
    for (const [recipient, userIds] of byRole) {
      const result = await sendToUsers(admin, userIds, bookingAlert({
        table: body.table,
        event: body.event,
        recipient,
        id: body.ids[0],
        status: booking.status,
        date: booking.preferred_date ?? booking.appointment_date,
        time: booking.preferred_time ?? booking.appointment_time,
        count: body.ids.length,
      }));
      sentCount += result.sentCount;
      firstFailure ??= result.firstFailure;
    }
    return json(200, { success: true, recipients: recipients.size, sentCount, ...(firstFailure ? { firstFailure } : {}) });
  } catch (error) {
    console.error("push-notify failed:", error);
    return json(500, { error: error instanceof Error ? error.message : "Push notification failed" });
  }
});
