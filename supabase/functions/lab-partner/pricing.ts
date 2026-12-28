// Money rules for lab partners. Kept free of runtime imports so the app and its tests share them.

/** The price a patient pays after a percentage discount, in whole rupees. */
export const discountedPrice = (price: number, discountPercentage: number): number => {
  const percent = Math.min(Math.max(Number(discountPercentage) || 0, 0), 100);
  return Math.max(Math.round((Number(price) || 0) * (1 - percent / 100)), 0);
};

/** The discount percentage a saved price pair stands for (0 when there is none). */
export const discountPercent = (price: number, discounted: number | null | undefined): number => {
  if (!price || discounted == null || discounted >= price) return 0;
  return Math.round(((price - discounted) / price) * 100);
};

export interface ReportOrder {
  user_id?: string | null;
  status?: string | null;
  is_availed?: boolean | null;
  original_total?: number | null;
  discounted_total?: number | null;
}

export interface LabReport {
  bookings: number;
  patients: number;
  pending: number;
  confirmed: number;
  completed: number;
  cancelled: number;
  discountAvailed: number;
  /** Bookings the share is worked out on: completed by the lab, or the patient confirmed the discount. */
  billable: number;
  originalTotal: number;
  discountGiven: number;
  collected: number;
  platformShare: number;
  labShare: number;
}

/** A booking counts for the share once the lab completed it or the patient confirmed using the discount. */
export const isBillable = (order: ReportOrder): boolean =>
  order.status !== "cancelled" && (order.status === "completed" || order.is_availed === true);

/** Totals for the lab's report; the MyPakLabs share is a percentage of what billable patients paid. */
export const labReport = (orders: ReportOrder[], sharePercentage: number): LabReport => {
  const share = Math.min(Math.max(Number(sharePercentage) || 0, 0), 100);
  const count = (status: string) => orders.filter((order) => order.status === status).length;
  const billable = orders.filter(isBillable);
  const originalTotal = billable.reduce((sum, order) => sum + (Number(order.original_total) || 0), 0);
  const collected = billable.reduce((sum, order) => sum + (Number(order.discounted_total) || 0), 0);
  const platformShare = Math.round(collected * share / 100);
  return {
    bookings: orders.length,
    patients: new Set(orders.map((order) => order.user_id).filter(Boolean)).size,
    pending: count("pending"),
    confirmed: count("confirmed"),
    completed: count("completed"),
    cancelled: count("cancelled"),
    discountAvailed: orders.filter((order) => order.is_availed === true && order.status !== "cancelled").length,
    billable: billable.length,
    originalTotal,
    discountGiven: Math.max(originalTotal - collected, 0),
    collected,
    platformShare,
    labShare: collected - platformShare,
  };
};
