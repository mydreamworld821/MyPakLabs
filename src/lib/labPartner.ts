import { invokeFunction } from "@/lib/invokeFunction";

export { discountedPrice, discountPercent, isBillable, labReport } from "../../supabase/functions/lab-partner/pricing";
export type { LabReport, ReportOrder } from "../../supabase/functions/lab-partner/pricing";

export interface LabApplication {
  id: string;
  firebase_uid: string;
  email: string | null;
  applicant_name: string;
  phone: string;
  designation: string | null;
  kind: "existing" | "new";
  lab_id: string | null;
  lab_name: string;
  city: string;
  address: string | null;
  patient_discount_percentage: number;
  share_percentage: number;
  mou_signed_name: string;
  mou_accepted_at: string;
  status: "pending" | "approved" | "rejected";
  admin_notes: string | null;
  reviewed_at: string | null;
  created_at: string;
  labs?: { id: string; name: string; slug: string; is_active: boolean } | null;
}

export interface LabTestRow {
  id: string;
  test_id: string;
  name: string;
  category: string | null;
  price: number;
  discounted_price: number | null;
  is_available: boolean;
}

/** Calls the lab partner service (applying, the partner's own lab, and the admin review). */
export const labPartner = async (body: Record<string, unknown>): Promise<{ data: any; error: Error | null }> => {
  const { data, error } = await invokeFunction("lab-partner", { body });
  if (error) {
    const reason = await (error as { context?: Response }).context?.json?.().catch(() => null);
    return { data: null, error: new Error(reason?.error || "Could not reach the server. Please try again.") };
  }
  return { data, error: null };
};

/** Same as labPartner, but throws so it can be used in queries and mutations. */
export const labPartnerOrThrow = async (body: Record<string, unknown>) => {
  const { data, error } = await labPartner(body);
  if (error) throw error;
  return data;
};

export const rupees = (value: number | null | undefined) => `PKR ${Math.round(Number(value) || 0).toLocaleString("en-PK")}`;

/** A date shown in Pakistan time. */
export const pktDate = (value: string | null | undefined) =>
  value
    ? new Date(value).toLocaleDateString("en-PK", { timeZone: "Asia/Karachi", day: "numeric", month: "short", year: "numeric" })
    : "-";
