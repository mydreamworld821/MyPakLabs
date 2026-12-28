// What a booking push alert says and where it opens.
// The wording is fixed here and built from the saved booking, never from the sender.

export const BOOKING_TABLES = ["orders", "appointments", "nurse_bookings", "medicine_orders"] as const;
export type BookingTable = (typeof BOOKING_TABLES)[number];
export type BookingEvent = "created" | "updated";
export type Recipient = "patient" | "provider" | "admin" | "moderator";

export interface BookingAlert {
  title: string;
  body: string;
  data: Record<string, string>;
}

const NAMES: Record<BookingTable, { one: string; many: string; title: string }> = {
  orders: { one: "lab test booking", many: "lab test bookings", title: "Lab test booking" },
  appointments: { one: "doctor appointment", many: "doctor appointments", title: "Doctor appointment" },
  nurse_bookings: { one: "nurse visit", many: "nurse visits", title: "Nurse visit" },
  medicine_orders: { one: "medicine order", many: "medicine orders", title: "Medicine order" },
};

const PROVIDER_URL: Record<BookingTable, string> = {
  orders: "/lab-dashboard",
  appointments: "/doctor-dashboard",
  nurse_bookings: "/nurse-dashboard",
  medicine_orders: "/pharmacy-dashboard",
};
const ADMIN_URL: Record<BookingTable, string> = {
  orders: "/admin/orders",
  appointments: "/admin/doctor-appointments",
  nurse_bookings: "/admin/nurse-bookings",
  medicine_orders: "/admin/medicine-orders",
};
const MODERATOR_URL: Record<BookingTable, string> = {
  orders: "/moderator",
  appointments: "/moderator/doctor-appointments",
  nurse_bookings: "/moderator/nurse-bookings",
  medicine_orders: "/moderator",
};

/** Where the alert opens for the person receiving it. */
export const bookingUrl = (table: BookingTable, recipient: Recipient): string =>
  recipient === "patient" ? "/my-bookings"
    : recipient === "provider" ? PROVIDER_URL[table]
    : recipient === "admin" ? ADMIN_URL[table]
    : MODERATOR_URL[table];

const DATE = /^\d{4}-\d{2}-\d{2}/;
const TIME = /^[0-9]{1,2}:[0-9]{2}(:[0-9]{2})?( ?[AP]M)?$/i;
const STATUS = /^[a-z_]{1,30}$/;
const PAST: Record<string, string> = { confirmed: "was confirmed", cancelled: "was cancelled", completed: "was completed" };

/** " on 2026-12-28 at 10:00 AM", using only values that look like a date and a time. */
export const whenText = (date: unknown, time: unknown): string => {
  const day = typeof date === "string" && DATE.test(date) ? date.slice(0, 10) : "";
  const hour = typeof time === "string" && TIME.test(time.trim()) ? time.trim() : "";
  return `${day ? ` on ${day}` : ""}${hour ? ` at ${hour}` : ""}`;
};

export function bookingAlert(input: {
  table: BookingTable;
  event: BookingEvent;
  recipient: Recipient;
  id: string;
  status?: unknown;
  date?: unknown;
  time?: unknown;
  count?: number;
}): BookingAlert {
  const name = NAMES[input.table];
  const count = Math.min(Math.max(Math.floor(input.count ?? 1), 1), 7);
  const when = whenText(input.date, input.time);
  const forPatient = input.recipient === "patient";
  const data = {
    type: "appointment",
    kind: input.table,
    event: input.event,
    entityId: input.id,
    priority: "normal",
    senderRole: "system",
    url: bookingUrl(input.table, input.recipient),
  };

  if (input.event === "created") {
    if (forPatient) {
      return { title: `${name.title} booked`, body: `Your ${name.one}${when} is booked. Open My Bookings for details.`, data };
    }
    const what = count > 1 ? `${count} ${name.many}, the first${when}` : `a ${name.one}${when}`;
    return {
      title: count > 1 ? `New ${name.one} request (${count} visits)` : `New ${name.one} request`,
      body: `A patient booked ${what}. Open your dashboard to respond.`,
      data,
    };
  }

  const status = typeof input.status === "string" && STATUS.test(input.status) ? input.status : "";
  const change = PAST[status] ?? (status ? `is now ${status.replace(/_/g, " ")}` : "was updated");
  const title = status && PAST[status] ? `${name.title} ${status}` : `${name.title} update`;
  return forPatient
    ? { title, body: `Your ${name.one}${when} ${change}. Open My Bookings for details.`, data: { ...data, status } }
    : { title, body: `A ${name.one}${when} ${change}. Open your dashboard for details.`, data: { ...data, status } };
}

/** Who hears about a booking: everyone involved except the person who made the change. */
export function bookingRecipients(input: {
  callerUid: string;
  patientUid?: string | null;
  providerUid?: string | null;
  staff?: Array<{ user_id: string; role: string }>;
}): Map<string, Recipient> {
  const out = new Map<string, Recipient>();
  const add = (uid: string | null | undefined, role: Recipient) => {
    if (uid && uid !== input.callerUid && !out.has(uid)) out.set(uid, role);
  };
  add(input.patientUid, "patient");
  add(input.providerUid, "provider");
  for (const member of input.staff ?? []) {
    if (member.role === "admin") add(member.user_id, "admin");
  }
  for (const member of input.staff ?? []) {
    if (member.role === "moderator") add(member.user_id, "moderator");
  }
  return out;
}
