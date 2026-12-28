// Emails for a lab test booking, sent through the registration outbox so each goes out once.
// The booking is read with the caller's own token; the lab's details come from the lab's record.
import { isEmail, isUuid, type Caller } from "../_shared/caller.ts";
import { firebaseDocument } from "../_shared/firebase.ts";
import { queueAndSend, type EmailEvent } from "../_shared/registration-emails/outbox.ts";
import { orderEmailPlan, orderPayload } from "./orderRules.ts";

// deno-lint-ignore no-explicit-any
export async function labOrderEmails(admin: any, caller: Caller, id: string, event: "created" | "updated"): Promise<number> {
  try {
    const order = await firebaseDocument(caller.token, "orders", id);
    if (!order || !isUuid(order.lab_id)) return 0;
    const plan = orderEmailPlan({ event, status: order.status, callerUid: caller.uid, patientUid: order.user_id });
    if (!plan.length) return 0;
    const { data: lab } = await admin.from("labs")
      .select("name, branches, contact_phone, contact_email, opening_time, closing_time").eq("id", order.lab_id).maybeSingle();
    if (!lab) return 0;
    const payload = orderPayload(id, order, lab);
    const patientKey = `lab_order:${id}:created:patient`;
    const events: EmailEvent[] = [];

    if (plan.includes("lab-order-request") && isEmail(caller.email)) {
      events.push({ key: patientKey, type: "lab_order", template: "lab-order-request", audience: "user", recipients: [caller.email], payload });
    }
    if (plan.includes("lab-order-lab")) {
      // Only the lab's approved partner account receives the request.
      const { data: partner } = await admin.from("lab_partner_applications").select("email")
        .eq("lab_id", order.lab_id).eq("status", "approved").maybeSingle();
      if (isEmail(partner?.email)) {
        events.push({ key: `lab_order:${id}:created:lab`, type: "lab_order", template: "lab-order-lab", audience: "user", recipients: [partner.email], payload });
      }
    }
    if (plan.includes("lab-order-confirmed")) {
      // The patient's verified address was saved with the first email, when they made the booking.
      const { data: first } = await admin.from("email_events").select("recipients").eq("event_key", patientKey).maybeSingle();
      const recipients = (first?.recipients ?? []).filter(isEmail);
      if (recipients.length) {
        events.push({ key: `lab_order:${id}:confirmed:patient`, type: "lab_order", template: "lab-order-confirmed", audience: "user", recipients, payload });
      }
    }
    return events.length ? await queueAndSend(admin, events) : 0;
  } catch (error) {
    console.error("Lab booking emails failed:", error instanceof Error ? error.message : error);
    return 0;
  }
}
