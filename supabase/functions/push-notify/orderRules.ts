// Which lab booking emails an announcement may send. Kept free of imports so tests share it.

export type OrderEmail = "lab-order-lab" | "lab-order-request" | "lab-order-confirmed";

/**
 * A new booking announced by the patient who made it goes to the lab (for confirmation) and to the patient.
 * A confirmed booking sends the confirmation to the patient only. Nothing else sends an email.
 */
export const orderEmailPlan = (input: {
  event: "created" | "updated"; status: unknown; callerUid: string; patientUid: unknown;
}): OrderEmail[] => {
  if (input.event === "created") {
    return input.status === "pending" && input.patientUid === input.callerUid ? ["lab-order-lab", "lab-order-request"] : [];
  }
  return input.status === "confirmed" ? ["lab-order-confirmed"] : [];
};

const line = (value: unknown, max = 200): string => (typeof value === "string" ? value.trim().slice(0, max) : "");
const amount = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);

/** "14:30" shown as "2:30 PM". */
export const clockLabel = (time: string): string => {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match) return time;
  const hours = Number(match[1]);
  return `${hours % 12 || 12}:${match[2]} ${hours < 12 ? "AM" : "PM"}`;
};

/** The details every lab booking email shows, taken from the saved booking and the lab's record. */
export const orderPayload = (id: string, order: Record<string, unknown>, lab: Record<string, unknown>) => {
  const tests = (Array.isArray(order.tests) ? order.tests : [])
    .map((item) => line((item as Record<string, unknown> | null)?.test_name, 120)).filter(Boolean).slice(0, 60);
  const branches = (Array.isArray(lab.branches) ? lab.branches : []).slice(0, 8).map((item) => {
    const branch = (item ?? {}) as Record<string, unknown>;
    return {
      name: [line(branch.name, 80), line(branch.city, 60)].filter(Boolean).join(", ") || "Branch",
      line: [line(branch.address, 300), line(branch.phone, 40), line(branch.timing, 80)].filter(Boolean).join(" · "),
    };
  }).filter((branch) => branch.line);
  const home = order.collection_type === "home";
  const charge = home ? Math.max(0, amount(order.home_collection_charge) ?? 0) : 0;
  const tests_total = amount(order.discounted_total);
  const lat = amount(order.patient_lat);
  const lng = amount(order.patient_lng);
  const address = line(order.patient_address, 400);
  return {
    // How the sample is given: at the lab, or collected at the patient's home at a booked time.
    collection: home ? "Home sample collection" : "Visit the lab",
    home_collection: home,
    collection_when: home ? [line(order.collection_date, 10), clockLabel(line(order.collection_time, 5))].filter(Boolean).join(" at ") : "",
    patient_details: home ? [amount(order.patient_age) != null ? `${amount(order.patient_age)} years` : "", line(order.patient_gender, 20)].filter(Boolean).join(", ") : "",
    patient_address: home ? address : "",
    map_link: !home ? "" : lat != null && lng != null
      ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
      : address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}` : "",
    home_charge: home ? charge : null,
    amount_due: tests_total == null ? null : tests_total + charge,
    order_id: id,
    unique_id: line(order.unique_id, 40),
    patient_name: line(order.patient_name, 120),
    patient_phone: line(order.patient_phone, 30),
    tests,
    original_total: amount(order.original_total),
    discount_percentage: amount(order.discount_percentage),
    discounted_total: amount(order.discounted_total),
    validity_date: line(order.validity_date, 10),
    lab_name: line(lab.name, 200),
    lab_phone: line(lab.contact_phone, 40),
    lab_email: line(lab.contact_email, 120),
    lab_timing: [line(lab.opening_time, 20), line(lab.closing_time, 20)].filter(Boolean).join(" – "),
    branches,
  };
};
