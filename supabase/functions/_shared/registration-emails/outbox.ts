// Outbox for registration emails: every email is first saved as one row keyed by its event,
// so it is sent once, logged, and can be sent again by an admin if delivery failed.
// Nothing here throws: a failed email must never stop a sign-up or an application.
import { doctorApplication } from "./doctor-application.ts";
import { type Audience, type Payload, type Rendered } from "./layout.ts";
import { newUserAdmin } from "./new-user-admin.ts";
import { nurseApplication } from "./nurse-application.ts";
import { labApplication } from "./lab-application.ts";
import { pharmacyApplication } from "./pharmacy-application.ts";
import { welcome } from "./welcome.ts";
import { providerDecision } from "./provider-decision.ts";
import { labOrderConfirmed, labOrderLab, labOrderRequest } from "./lab-order.ts";
import { bookingConfirmed, bookingProvider, bookingRequest } from "./booking.ts";

// deno-lint-ignore no-explicit-any
type Admin = any;

const SENDER = "MyPakLabs <support@mypaklabs.com>";
const REPLY_TO = "support@mypaklabs.com";
const DEFAULT_ADMINS = ["support@mypaklabs.com", "mhmmdaqib@gmail.com"];
const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;

export const TEMPLATES = {
  "new-user-admin": (p: Payload, _a: Audience) => newUserAdmin(p),
  "welcome": (p: Payload, _a: Audience) => welcome(p),
  "doctor-application": doctorApplication,
  "nurse-application": nurseApplication,
  "pharmacy-application": pharmacyApplication,
  "lab-application": labApplication,
  "provider-decision": (p: Payload, _a: Audience) => providerDecision(p),
  "lab-order-lab": (p: Payload, _a: Audience) => labOrderLab(p),
  "lab-order-request": (p: Payload, _a: Audience) => labOrderRequest(p),
  "lab-order-confirmed": (p: Payload, _a: Audience) => labOrderConfirmed(p),
  "booking-provider": (p: Payload, _a: Audience) => bookingProvider(p),
  "booking-request": (p: Payload, _a: Audience) => bookingRequest(p),
  "booking-confirmed": (p: Payload, _a: Audience) => bookingConfirmed(p),
} satisfies Record<string, (p: Payload, a: Audience) => Rendered>;
export type Template = keyof typeof TEMPLATES;

/** Admin inboxes come from the ADMIN_NOTIFICATION_EMAILS secret, never from a request. */
export const adminRecipients = (): string[] => {
  const configured = (Deno.env.get("ADMIN_NOTIFICATION_EMAILS") ?? "")
    .split(",").map((item) => item.trim().toLowerCase()).filter((item) => EMAIL.test(item));
  return configured.length ? [...new Set(configured)] : DEFAULT_ADMINS;
};

export type EmailEvent = {
  key: string; type: string; template: Template; audience: Audience; recipients: string[]; payload: Payload;
};

/** Saves the events; one already saved (same key) is skipped. Returns the ids of the new rows. */
export async function queueEmails(admin: Admin, events: EmailEvent[]): Promise<string[]> {
  try {
    const rows = events
      .map((event) => ({ ...event, recipients: event.recipients.filter((item) => EMAIL.test(item)) }))
      .filter((event) => event.recipients.length)
      .map((event) => ({
        event_key: event.key, event_type: event.type, template: event.template, audience: event.audience,
        recipients: event.recipients, payload: event.payload,
      }));
    if (!rows.length) return [];
    const { data, error } = await admin.from("email_events")
      .upsert(rows, { onConflict: "event_key", ignoreDuplicates: true }).select("id");
    if (error) throw error;
    return (data ?? []).map((row: { id: string }) => row.id);
  } catch (error) {
    console.error("Emails could not be queued:", error instanceof Error ? error.message : error);
    return [];
  }
}

/** A short fingerprint of a text, used inside event keys. */
export const fingerprint = (value: unknown): string => {
  let hash = 5381;
  for (const ch of String(value ?? "")) hash = ((hash * 33) ^ ch.codePointAt(0)!) >>> 0;
  return hash.toString(36);
};

const short = (value: unknown) => String(value ?? "Unknown error").slice(0, 500);

/** Sends one saved email. `from` lists the states it may be picked up from, so two runs never send it twice. */
export async function deliverEmail(admin: Admin, id: string, from: string[] = ["pending"]): Promise<boolean> {
  try {
    const now = new Date().toISOString();
    const claim = await admin.from("email_events")
      .update({ status: "sending", updated_at: now }).eq("id", id).in("status", from).select("*").maybeSingle();
    const row = claim.data;
    if (claim.error || !row) return false;
    const finish = (patch: Record<string, unknown>) =>
      admin.from("email_events")
        .update({ ...patch, attempts: (row.attempts ?? 0) + 1, updated_at: new Date().toISOString() }).eq("id", id);
    try {
      const render = TEMPLATES[row.template as Template];
      if (!render) throw new Error(`Unknown template ${row.template}`);
      const key = Deno.env.get("RESEND_API_KEY");
      if (!key) throw new Error("RESEND_API_KEY is not configured");
      const { subject, html } = render(row.payload ?? {}, row.audience === "admin" ? "admin" : "user");
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          // Resend ignores a second send with the same key, a second guard against duplicates.
          "Idempotency-Key": `${row.event_key}:${(row.attempts ?? 0) + 1}`.slice(0, 256),
        },
        body: JSON.stringify({ from: SENDER, to: row.recipients, reply_to: REPLY_TO, subject, html }),
      });
      const text = await response.text();
      if (!response.ok) {
        console.error(`Resend refused email ${row.event_key} [${response.status}]: ${text}`);
        await finish({ status: "failed", subject, sender: SENDER, last_error: short(`[${response.status}] ${text}`) });
        return false;
      }
      let messageId: string | null = null;
      try { messageId = JSON.parse(text)?.id ?? null; } catch { /* no id */ }
      await finish({
        status: "sent", subject, sender: SENDER, last_error: null, provider_message_id: messageId,
        sent_at: new Date().toISOString(),
      });
      return true;
    } catch (error) {
      console.error(`Email ${row.event_key} failed:`, error instanceof Error ? error.message : error);
      await finish({ status: "failed", last_error: short(error instanceof Error ? error.message : error) });
      return false;
    }
  } catch (error) {
    console.error("Email delivery failed:", error instanceof Error ? error.message : error);
    return false;
  }
}

/** Saves the events, then sends the new ones after the response has gone out. */
export async function queueAndSend(admin: Admin, events: EmailEvent[]): Promise<number> {
  const ids = await queueEmails(admin, events);
  const work = (async () => { for (const id of ids) await deliverEmail(admin, id); })();
  // deno-lint-ignore no-explicit-any
  const runtime = (globalThis as any).EdgeRuntime;
  if (runtime?.waitUntil) runtime.waitUntil(work); else await work;
  return ids.length;
}
