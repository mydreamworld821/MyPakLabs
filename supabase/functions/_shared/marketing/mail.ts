// Sends promotional emails through Resend, always from the verified MyPakLabs address,
// and keeps the unsubscribe list. Used by the admin function and by the private email links.
import { cleanEmail, validEmail, type Role } from "./audience.ts";
import { renderCampaign, safeUrl, SENDER_EMAIL, SITE, type CampaignContent, type Settings } from "./render.ts";

// deno-lint-ignore no-explicit-any
type Db = any;
const RESEND = "https://api.resend.com";
const FUNCTIONS = `${Deno.env.get("SUPABASE_URL")}/functions/v1`;
const key = () => {
  const value = Deno.env.get("RESEND_API_KEY");
  if (!value) throw new Error("RESEND_API_KEY is not configured");
  return value;
};
const headers = () => ({ Authorization: `Bearer ${key()}`, "Content-Type": "application/json" });
export const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export type RecipientRow = {
  id: string; email: string; name: string; city: string; role: string; lab_name: string;
  registered_at: string | null; token: string; attempts: number;
};
// deno-lint-ignore no-explicit-any
export type CampaignRow = CampaignContent & { id: string; sender_name: string; reply_to: string; scheduled_at: string | null } & Record<string, any>;

const senderName = (value: unknown) => (String(value ?? "").replace(/[<>"\r\n]/g, "").trim() || "MyPakLabs").slice(0, 60);

/** The complete message for one person, with their own private links. */
export function message(campaign: CampaignRow, settings: Settings, recipient: RecipientRow) {
  const link = (kind: string) => `${FUNCTIONS}/marketing-link?t=${recipient.token}&k=${kind}`;
  const mail = renderCampaign(campaign, {
    name: recipient.name, email: recipient.email, city: recipient.city, roles: [recipient.role as Role],
    registered_at: recipient.registered_at, lab_name: recipient.lab_name,
  }, {
    cta: link("click"), banner: link("banner"), pixel: link("open"),
    unsubscribe: `${SITE}/email-preferences?t=${recipient.token}`,
  }, settings);
  const replyTo = [campaign.reply_to, settings.reply_to, SENDER_EMAIL].map(cleanEmail).find(validEmail)!;
  return {
    from: `${senderName(campaign.sender_name || settings.sender_name)} <${SENDER_EMAIL}>`,
    to: [recipient.email], reply_to: replyTo, subject: mail.subject, html: mail.html, text: mail.text,
    headers: {
      // Lets Gmail and others show their own "Unsubscribe" button, which works in one click.
      "List-Unsubscribe": `<${link("unsub")}>, <mailto:${SENDER_EMAIL}?subject=Unsubscribe>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}

export type SendResult = { ok: true; id: string | null } | { ok: false; busy: boolean; error: string };
const failure = (status: number, text: string): SendResult =>
  ({ ok: false, busy: status === 429 || status >= 500, error: `[${status}] ${text}`.slice(0, 400) });

export async function sendOne(body: Record<string, unknown>, idempotency?: string): Promise<SendResult> {
  try {
    const response = await fetch(`${RESEND}/emails`, {
      method: "POST",
      headers: { ...headers(), ...(idempotency ? { "Idempotency-Key": idempotency.slice(0, 256) } : {}) },
      body: JSON.stringify(body),
    });
    const text = await response.text();
    if (!response.ok) return failure(response.status, text);
    let id: string | null = null;
    try { id = JSON.parse(text)?.id ?? null; } catch { /* no id */ }
    return { ok: true, id };
  } catch (error) {
    return { ok: false, busy: true, error: error instanceof Error ? error.message : "Network error" };
  }
}

/** Up to 100 messages in one request; the answer lists one id per message, in order. */
export async function sendMany(bodies: Record<string, unknown>[], idempotency: string): Promise<SendResult[] | SendResult> {
  try {
    const response = await fetch(`${RESEND}/emails/batch`, {
      method: "POST", headers: { ...headers(), "Idempotency-Key": idempotency.slice(0, 256) }, body: JSON.stringify(bodies),
    });
    const text = await response.text();
    if (!response.ok) return failure(response.status, text);
    const ids: Array<{ id?: string }> = JSON.parse(text)?.data ?? [];
    if (ids.length !== bodies.length) return bodies.map(() => ({ ok: true, id: null }));
    return ids.map((item) => ({ ok: true, id: item?.id ?? null }));
  } catch (error) {
    return { ok: false, busy: true, error: error instanceof Error ? error.message : "Network error" };
  }
}

/** Stops an email that is still waiting for its scheduled time. */
export async function cancelScheduled(messageId: string): Promise<boolean> {
  try {
    const response = await fetch(`${RESEND}/emails/${encodeURIComponent(messageId)}/cancel`, { method: "POST", headers: headers() });
    await response.text();
    return response.ok;
  } catch { return false; }
}

/** What happened to a sent email: delivered, bounced, complained or still on its way. */
export async function deliveryState(messageId: string): Promise<{ state: string | null; refused: boolean }> {
  const response = await fetch(`${RESEND}/emails/${encodeURIComponent(messageId)}`, { headers: headers() });
  const text = await response.text();
  if (!response.ok) return { state: null, refused: response.status === 401 || response.status === 403 };
  try { return { state: String(JSON.parse(text)?.last_event ?? "") || null, refused: false }; } catch { return { state: null, refused: false }; }
}

/** Addresses that must not get promotional emails. */
export async function suppressedEmails(db: Db): Promise<Set<string>> {
  const out = new Set<string>();
  for (let from = 0; from < 100000; from += 1000) {
    const { data, error } = await db.from("marketing_unsubscribes").select("email")
      .eq("status", "unsubscribed").order("email").range(from, from + 999);
    if (error) throw error;
    for (const row of data ?? []) out.add(row.email);
    if ((data ?? []).length < 1000) break;
  }
  return out;
}

/** Puts an address on the unsubscribe list and stops its emails that are still scheduled. */
export async function unsubscribe(db: Db, emailRaw: string, reason: "unsubscribed" | "bounced" | "complained" | "admin", campaignId?: string | null, uid?: string | null) {
  const email = cleanEmail(emailRaw);
  if (!validEmail(email)) return;
  const now = new Date().toISOString();
  await db.from("marketing_unsubscribes").upsert({
    email, reason, status: "unsubscribed", updated_at: now, created_at: now,
    ...(campaignId ? { campaign_id: campaignId } : {}), ...(uid ? { uid } : {}),
  }, { onConflict: "email" });
  const { data: waiting } = await db.from("marketing_recipients")
    .select("id, status, provider_message_id, marketing_campaigns!inner(status, scheduled_at)")
    .eq("email", email).in("status", ["pending", "sent"]).limit(50);
  for (const row of waiting ?? []) {
    const campaign = row.marketing_campaigns;
    const future = campaign?.scheduled_at && new Date(campaign.scheduled_at).getTime() > Date.now();
    if (row.status === "pending") {
      await db.from("marketing_recipients").update({ status: "cancelled", error: "Unsubscribed" }).eq("id", row.id).eq("status", "pending");
    } else if (future && row.provider_message_id && await cancelScheduled(row.provider_message_id)) {
      await db.from("marketing_recipients").update({ status: "cancelled", error: "Unsubscribed before the scheduled time" }).eq("id", row.id);
    }
  }
}

export { safeUrl };
