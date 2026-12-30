// What a booking slip shows and what a confirm link may do. Kept free of imports so tests share it.

export const BOOKING_TABLES = ["orders", "appointments", "nurse_bookings", "medicine_orders"] as const;
export type BookingTable = (typeof BOOKING_TABLES)[number];
export type SlipRow = [string, string];
export type Slip = {
  kind: string; unique_id: string; provider_name: string; patient_name: string; status: string; rows: SlipRow[];
};
export type Provider = { name?: string; phone?: string; address?: string };

export const KIND: Record<BookingTable, string> = {
  orders: "Lab test booking",
  appointments: "Doctor appointment",
  nurse_bookings: "Nurse visit",
  medicine_orders: "Medicine order",
};

/** The status a provider's confirmation saves: the pharmacy's own button saves "accepted". */
export const confirmedStatus = (table: BookingTable): string => (table === "medicine_orders" ? "accepted" : "confirmed");
export const isConfirmed = (status: unknown): boolean => status === "confirmed" || status === "accepted";

/** A confirm link only ever confirms a booking that is still waiting; it never reopens or changes another one. */
export const confirmDecision = (status: unknown): "confirm" | "already" | "closed" =>
  status === "pending" ? "confirm" : status === "cancelled" || status === "rejected" ? "closed" : "already";

const line = (value: unknown, max = 200): string =>
  (typeof value === "string" ? value : typeof value === "number" ? String(value) : "").trim().slice(0, max);
const amount = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);
const money = (value: unknown): string => (amount(value) == null ? "" : `PKR ${Math.round(amount(value)!).toLocaleString("en-US")}`);
const clock = (time: string): string => {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match) return time;
  const hours = Number(match[1]);
  return `${hours % 12 || 12}:${match[2]} ${hours < 12 ? "AM" : "PM"}`;
};
const when = (date: unknown, time: unknown): string =>
  [line(date, 10), clock(line(time, 20))].filter(Boolean).join(" at ");

type Doc = Record<string, unknown>;

const orderRows = (order: Doc): SlipRow[] => {
  const home = order.collection_type === "home";
  const charge = home ? Math.max(0, amount(order.home_collection_charge) ?? 0) : 0;
  const tests = (Array.isArray(order.tests) ? order.tests : [])
    .map((item) => line((item as Doc | null)?.test_name, 120)).filter(Boolean).slice(0, 60).join(", ");
  const total = amount(order.discounted_total);
  return [
    ["Tests", tests],
    ["Total price", money(order.original_total)],
    ["Discount", amount(order.discount_percentage) ? `${amount(order.discount_percentage)}%` : ""],
    ["Sample collection", home ? "Home sample collection" : "Visit the lab"],
    ...(home ? [
      ["Collection date and time", when(order.collection_date, order.collection_time)],
      ["Age and gender", [amount(order.patient_age) != null ? `${amount(order.patient_age)} years` : "", line(order.patient_gender, 20)].filter(Boolean).join(", ")],
      ["Collection address", line(order.patient_address, 400)],
      ["Home collection charge", charge === 0 ? "Free" : money(charge)],
    ] as SlipRow[] : []),
    ["Amount to pay", total == null ? "" : money(total + charge)],
    ["Valid until", line(order.validity_date, 10)],
  ];
};

const appointmentRows = (item: Doc): SlipRow[] => [
  ["Date and time", when(item.appointment_date, item.appointment_time)],
  ["Consultation", item.consultation_type === "online" ? "Video consultation" : "In-clinic visit"],
  ["Location", line(item.location_name, 200)],
  ["Fee", money(item.fee)],
];

const nurseRows = (visits: Doc[]): SlipRow[] => {
  const first = visits[0];
  const price = amount(first.offered_price);
  return [
    ["Service", line(first.service_needed, 300)],
    ...(visits.length > 1
      ? visits.slice(0, 7).map((visit, index): SlipRow => [`Visit ${index + 1}`, when(visit.preferred_date, visit.preferred_time)])
      : [["Date and time", when(first.preferred_date, first.preferred_time)] as SlipRow]),
    ["Address", line(first.patient_address, 400)],
    ["Price per visit", money(price)],
    ["Total", money(amount(first.offer_total) ?? (price == null ? null : price * visits.length))],
    ["Notes", line(first.notes, 400)],
  ];
};

const medicineRows = (order: Doc): SlipRow[] => {
  const medicines = (Array.isArray(order.medicines) ? order.medicines : []).slice(0, 40).map((item) => {
    const medicine = (item ?? {}) as Doc;
    const name = line(medicine.name, 120);
    return name ? `${name}${line(medicine.quantity, 10) ? ` × ${line(medicine.quantity, 10)}` : ""}` : "";
  }).filter(Boolean).join(", ");
  return [
    ["Medicines", medicines || (line(order.prescription_url, 10) ? "As per the uploaded prescription" : "")],
    ["Delivery address", line(order.delivery_address, 400)],
    ["Notes", line(order.notes, 400)],
  ];
};

const PROVIDER_LABEL: Record<BookingTable, string> = {
  orders: "Lab", appointments: "Doctor", nurse_bookings: "Nurse", medicine_orders: "Pharmacy",
};

/** The slip for one booking (or one group of nurse visits), built only from the saved records. */
export const slipFor = (table: BookingTable, bookings: Doc[], provider: Provider): Slip => {
  const first = bookings[0] ?? {};
  const patient = line(first.patient_name, 120) || line(first.customer_name, 120);
  const phone = line(first.patient_phone, 30) || line(first.customer_phone, 30);
  // A group of visits shares one booking number; each visit only adds "-1", "-2".
  const unique = line(first.unique_id, 40);
  const unique_id = table === "nurse_bookings" && bookings.length > 1 ? unique.replace(/-\d$/, "") : unique;
  const details = table === "orders" ? orderRows(first)
    : table === "appointments" ? appointmentRows(first)
    : table === "nurse_bookings" ? nurseRows(bookings)
    : medicineRows(first);
  const rows: SlipRow[] = [
    ["Booking ID", unique_id],
    [PROVIDER_LABEL[table], line(provider.name, 200)],
    // A doctor's or nurse's own phone number is never shown.
    ...(table === "orders" || table === "medicine_orders" ? [
      [`${PROVIDER_LABEL[table]} phone`, line(provider.phone, 40)],
      [`${PROVIDER_LABEL[table]} address`, line(provider.address, 300)],
    ] as SlipRow[] : []),
    [table === "medicine_orders" ? "Customer" : "Patient", patient],
    [table === "medicine_orders" ? "Customer phone" : "Patient phone", phone],
    ...details,
  ];
  return {
    kind: KIND[table], unique_id, provider_name: line(provider.name, 200), patient_name: patient,
    status: line(first.status, 30) || "pending",
    rows: rows.filter((row) => row[1]),
  };
};
