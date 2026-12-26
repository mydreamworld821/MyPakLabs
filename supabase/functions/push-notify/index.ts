// Push notifications for the signed-in Firebase user:
//  - register / unregister: remembers which devices belong to the verified account
//  - booking: tells the other people on a booking that it was made or changed
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { authenticate, isUuid } from "../_shared/caller.ts";
import { firebaseRecord } from "../_shared/firebase.ts";
import { sendToUsers } from "../_shared/push.ts";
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

    // The booking is read with the caller's own token, so only someone allowed to see it can announce it.
    const booking = await firebaseRecord(caller.token, body.table, body.ids[0]);
    if (!booking) return json(404, { error: "Booking not found" });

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
