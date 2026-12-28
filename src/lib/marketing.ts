import { FunctionsHttpError } from "@supabase/supabase-js";
import { useQuery } from "@tanstack/react-query";
import { invokeFunction } from "@/lib/invokeFunction";
import type { Person, Role } from "../../supabase/functions/_shared/marketing/audience";
import type { Design, Reader, Settings } from "../../supabase/functions/_shared/marketing/render";

export {
  audienceCounts, ROLE_LABEL, ROLES, selectRecipients, validEmail,
} from "../../supabase/functions/_shared/marketing/audience";
export type { Person, Role } from "../../supabase/functions/_shared/marketing/audience";
export { renderCampaign, safeUrl, SITE, VARIABLES } from "../../supabase/functions/_shared/marketing/render";
export type { Design, Reader, Settings } from "../../supabase/functions/_shared/marketing/render";
export { CAMPAIGN_TEMPLATES, CAMPAIGN_TYPES } from "../../supabase/functions/_shared/marketing/templates";
export type { CampaignTemplate } from "../../supabase/functions/_shared/marketing/templates";

export type CampaignStatus = "draft" | "sending" | "scheduled" | "sent" | "cancelled";
export interface Audience { mode: "all" | "roles"; roles: Role[]; emails: string[] | null }
export interface Campaign {
  id?: string; name: string; description: string; type: string; template: string | null;
  subject: string; preview_text: string; sender_name: string; reply_to: string;
  audience: Audience; design: Design; link: { name: string; url: string };
  status?: CampaignStatus; scheduled_at?: string | null; sent_at?: string | null; created_at?: string; updated_at?: string;
}
export interface Stats {
  campaign_id: string; recipients: number; sent: number; failed: number; pending: number; cancelled: number;
  delivered: number; bounced: number; opened: number; clicked: number; clicks: number; banner_clicks: number; unsubscribed: number;
}
export interface Overview { campaigns: Campaign[]; stats: Stats[]; settings: Settings; unsubscribed: number; sender_email: string }
export interface AudienceData {
  people: Person[]; accountsLoaded: boolean;
  counts: { registered: number; eligible: number; unsubscribed: number; invalid: number; disabled: number; byRole: Record<Role, { total: number; eligible: number }> };
}

export const NO_STATS: Omit<Stats, "campaign_id"> = {
  recipients: 0, sent: 0, failed: 0, pending: 0, cancelled: 0, delivered: 0, bounced: 0, opened: 0, clicked: 0, clicks: 0, banner_clicks: 0, unsubscribed: 0,
};

/** Calls the admin marketing backend; a refusal becomes an Error carrying the backend's own message. */
export const marketing = async <T = any>(body: Record<string, unknown>): Promise<T> => {
  const { data, error } = await invokeFunction("marketing", { body });
  if (error) {
    let message = error.message;
    if (error instanceof FunctionsHttpError) {
      try { message = (await error.context.json())?.error ?? message; } catch { /* keep the default */ }
    }
    throw new Error(message);
  }
  return data as T;
};

export const useOverview = () =>
  useQuery({ queryKey: ["marketing", "overview"], queryFn: () => marketing<Overview>({ action: "overview" }) });
export const useAudience = () =>
  useQuery({ queryKey: ["marketing", "audience"], queryFn: () => marketing<AudienceData>({ action: "audience" }), staleTime: 2 * 60 * 1000 });

export const emptyCampaign = (settings?: Settings): Campaign => ({
  name: "", description: "", type: "General Promotion", template: null, subject: "", preview_text: "",
  sender_name: settings?.sender_name ?? "MyPakLabs", reply_to: settings?.reply_to ?? "support@mypaklabs.com",
  audience: { mode: "roles", roles: [], emails: null },
  design: { banner_width: 100, button_shape: "rounded", cta_text: "", signoff: "MyPakLabs Team" },
  link: { name: "", url: "" },
});

/** A percentage with one decimal; 0 when nothing was sent. */
export const rate = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);

export const statsOf = (overview: Overview | undefined, id?: string): Omit<Stats, "campaign_id"> =>
  overview?.stats.find((row) => row.campaign_id === id) ?? NO_STATS;

/** Who a campaign goes to, in a few words. */
export const audienceLabel = (audience: Audience | undefined, labels: Record<Role, string>) => {
  if (!audience) return "Not chosen";
  const base = audience.mode === "all" ? "All eligible users" : audience.roles.map((role) => labels[role]).join(", ") || "Not chosen";
  return audience.emails ? `${base} (${audience.emails.length} selected)` : base;
};

/**
 * Keeps sending a launched campaign until nothing is waiting. Stops with a message when the
 * mail service keeps refusing (for example its daily limit), so the admin can continue later.
 */
export async function sendUntilDone(id: string, onProgress: (left: number) => void): Promise<{ done: boolean; note: string }> {
  let idle = 0;
  for (let round = 0; round < 2000; round++) {
    const result = await marketing<{ done: boolean; remaining: number; sent: number; failed: number; note?: string }>({ action: "process", id });
    onProgress(result.remaining);
    if (result.done) return { done: true, note: "" };
    idle = result.sent + result.failed > 0 ? 0 : idle + 1;
    if (idle >= 3) return { done: false, note: result.note || "The mail service is busy." };
    if (idle) await new Promise((resolve) => setTimeout(resolve, 2500));
  }
  return { done: false, note: "Sending is taking long; press Continue sending." };
}

/** People used to preview an email before it is sent. */
export const SAMPLE_READERS: Record<Role, Reader> = {
  customer: { name: "Ahmed Khan", email: "ahmed@example.com", city: "Islamabad", roles: ["customer"], registered_at: "2026-03-14T09:00:00Z" },
  nurse: { name: "Sara Malik", email: "sara@example.com", city: "Lahore", roles: ["nurse"], registered_at: "2026-05-02T09:00:00Z" },
  doctor: { name: "Dr. Ali Raza", email: "ali@example.com", city: "Rawalpindi", roles: ["doctor"], registered_at: "2026-01-20T09:00:00Z" },
  pharmacy: { name: "Usman Tariq", email: "usman@example.com", city: "Karachi", roles: ["pharmacy"], registered_at: "2026-06-11T09:00:00Z" },
  lab: { name: "Hina Qureshi", email: "hina@example.com", city: "Peshawar", roles: ["lab"], registered_at: "2026-08-08T09:00:00Z", lab_name: "City Diagnostic Laboratory" },
};

/** Time zones offered when scheduling; each is a fixed number of hours ahead of UTC. */
export const TIME_ZONES = [
  { id: "PKT", label: "Pakistan Standard Time (PKT)", hours: 5 },
  { id: "GST", label: "Gulf Standard Time (Dubai)", hours: 4 },
  { id: "AST", label: "Arabia Standard Time (Riyadh)", hours: 3 },
  { id: "UTC", label: "UTC", hours: 0 },
];
/** The exact moment for a date (YYYY-MM-DD) and time (HH:MM) picked in one of those time zones. */
export const scheduledMoment = (date: string, time: string, zoneHours: number): string | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const clock = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match || !clock) return null;
  const utc = Date.UTC(+match[1], +match[2] - 1, +match[3], +clock[1] - zoneHours, +clock[2]);
  return Number.isNaN(utc) ? null : new Date(utc).toISOString();
};
export const pktDateTime = (iso?: string | null) =>
  iso ? `${new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Karachi", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true })} PKT` : "—";
