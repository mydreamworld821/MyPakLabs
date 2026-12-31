// Private booking links (slip page, provider's confirm button) and the service account access the
// confirm link needs: nobody is signed in when a provider confirms from an email.
import { importPKCS8, SignJWT } from "npm:jose@5";
import { decode } from "../firebase.ts";
import { queueAndSend } from "../registration-emails/outbox.ts";
import type { BookingTable, Slip } from "./slip.ts";

// deno-lint-ignore no-explicit-any
type Admin = any;

const FIREBASE_PROJECT_ID = "mypaklabs-4e035";
export const DOCUMENTS = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/default/documents`;
export const SITE = "https://www.mypaklabs.com";
const CONFIRM_DAYS = 14;

let cached: { token: string; until: number } | null = null;

/** A short-lived Firebase token for the service account; null when the secret is missing or refused. */
export async function serviceToken(): Promise<string | null> {
  if (cached && cached.until > Date.now()) return cached.token;
  try {
    const account = JSON.parse(Deno.env.get("FIREBASE_SERVICE_ACCOUNT") ?? "");
    if (!account?.client_email || !account?.private_key) return null;
    const key = await importPKCS8(account.private_key, "RS256");
    const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/datastore" })
      .setProtectedHeader({ alg: "RS256", typ: "JWT" }).setIssuer(account.client_email)
      .setAudience("https://oauth2.googleapis.com/token").setIssuedAt().setExpirationTime("10m").sign(key);
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
    });
    const data = await response.json();
    if (!response.ok || !data.access_token) throw new Error("Firebase refused the service account.");
    cached = { token: data.access_token, until: Date.now() + 8 * 60_000 };
    return cached.token;
  } catch (error) {
    console.error("Service account token failed:", error instanceof Error ? error.message : error);
    return null;
  }
}

export type SavedBooking = { data: Record<string, unknown>; updateTime: string };

/** Reads a booking as the service account. `undefined` means Firebase could not be reached. */
export async function savedBooking(table: BookingTable, id: string): Promise<SavedBooking | null | undefined> {
  const token = await serviceToken();
  if (!token) return undefined;
  const response = await fetch(`${DOCUMENTS}/${table}/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 404) return null;
  if (!response.ok) {
    console.error(`Reading ${table}/${id} failed [${response.status}]: ${await response.text()}`);
    return undefined;
  }
  const body = await response.json();
  return { data: decode({ mapValue: { fields: body?.fields ?? {} } }) as Record<string, unknown>, updateTime: String(body?.updateTime ?? "") };
}

/** Changes text fields of a booking, only if it has not changed since it was read. */
export async function changeBooking(table: BookingTable, id: string, updateTime: string, fields: Record<string, string>): Promise<boolean> {
  const token = await serviceToken();
  if (!token) return false;
  const query = new URLSearchParams();
  for (const key of Object.keys(fields)) query.append("updateMask.fieldPaths", key);
  if (updateTime) query.set("currentDocument.updateTime", updateTime); else query.set("currentDocument.exists", "true");
  const response = await fetch(`${DOCUMENTS}/${table}/${encodeURIComponent(id)}?${query}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ fields: Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, { stringValue: value }])) }),
  });
  if (!response.ok) console.error(`Changing ${table}/${id} failed [${response.status}]: ${await response.text()}`);
  return response.ok;
}

const newToken = (): string =>
  [...crypto.getRandomValues(new Uint8Array(32))].map((byte) => byte.toString(16).padStart(2, "0")).join("");

export type BookingLinks = { slip_link: string; confirm_link: string };

/** Makes the two private links of a booking once; a second call returns the same links. */
export async function createLinks(
  admin: Admin, input: { table: BookingTable; ids: string[]; slip: Slip; patientEmail?: string | null },
): Promise<BookingLinks | null> {
  const expires = new Date(Date.now() + CONFIRM_DAYS * 86_400_000).toISOString();
  const rows = (["slip", "confirm"] as const).map((purpose) => ({
    token: newToken(), purpose, booking_table: input.table, booking_id: input.ids[0], booking_ids: input.ids,
    snapshot: input.slip, patient_email: input.patientEmail ?? null, expires_at: purpose === "confirm" ? expires : null,
  }));
  const saved = await admin.from("booking_links")
    .upsert(rows, { onConflict: "booking_table,booking_id,purpose", ignoreDuplicates: true });
  if (saved.error) {
    console.error("Booking links could not be saved:", saved.error.message);
    return null;
  }
  const { data } = await admin.from("booking_links").select("token, purpose")
    .eq("booking_table", input.table).eq("booking_id", input.ids[0]);
  const token = (purpose: string) => (data ?? []).find((row: { purpose: string }) => row.purpose === purpose)?.token;
  if (!token("slip") || !token("confirm")) return null;
  return { slip_link: `${SITE}/booking-slip/${token("slip")}`, confirm_link: `${SITE}/confirm-booking/${token("confirm")}` };
}

/** The slip link of a booking, when it has one. */
export async function slipLink(admin: Admin, table: BookingTable, id: string): Promise<string> {
  const { data } = await admin.from("booking_links").select("token")
    .eq("booking_table", table).eq("booking_id", id).eq("purpose", "slip").maybeSingle();
  return data?.token ? `${SITE}/booking-slip/${data.token}` : "";
}

/**
 * Emails the patient that the booking is confirmed, once. The address and the details are the ones saved
 * with the first email, when the patient made the booking, so they never come from a request.
 */
export async function confirmedEmail(admin: Admin, table: BookingTable, id: string): Promise<number> {
  try {
    const prefix = table === "orders" ? `lab_order:${id}` : `booking:${table}:${id}`;
    const { data: first } = await admin.from("email_events").select("recipients, payload")
      .eq("event_key", `${prefix}:created:patient`).maybeSingle();
    if (!first?.recipients?.length) return 0;
    return await queueAndSend(admin, [{
      key: `${prefix}:confirmed:patient`, type: table === "orders" ? "lab_order" : "booking",
      template: table === "orders" ? "lab-order-confirmed" : "booking-confirmed", audience: "user",
      recipients: first.recipients, payload: { ...(first.payload ?? {}), slip_link: await slipLink(admin, table, id) },
    }]);
  } catch (error) {
    console.error("Confirmation email failed:", error instanceof Error ? error.message : error);
    return 0;
  }
}
