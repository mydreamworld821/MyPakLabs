// Home sample collection: the times a lab offers and what a patient must fill in.
// Kept free of imports so the tests and every screen share one set of rules.

export const WEEK_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export const SLOT_LENGTHS = [30, 45, 60, 90, 120] as const;
/** How many days ahead a patient may book a collection. */
export const BOOKING_WINDOW_DAYS = 14;
/** A slot must start at least this many minutes from now. */
export const NOTICE_MINUTES = 60;

export interface CollectionSettings {
  home_collection_enabled?: boolean | null;
  home_collection_charge?: number | null;
  home_collection_days?: string[] | null;
  home_collection_start?: string | null;
  home_collection_end?: string | null;
  home_collection_slot_minutes?: number | null;
}

export interface CollectionDetails {
  patient_name: string;
  patient_phone: string;
  patient_age: string;
  patient_gender: string;
  patient_address: string;
  patient_lat: number | null;
  patient_lng: number | null;
  collection_date: string;
  collection_time: string;
}

const pad = (value: number) => String(value).padStart(2, "0");

/** "14:30" as minutes after midnight, or null when it is not a time. */
export const minutesOf = (time: string | null | undefined): number | null => {
  const match = /^(\d{1,2}):(\d{2})$/.exec((time ?? "").trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : null;
};

const clock = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;

export const slotMinutes = (value: unknown): number =>
  (SLOT_LENGTHS as readonly number[]).includes(Number(value)) ? Number(value) : 60;

/** Every slot start between the first and last collection time; a slot must end by the last time. */
export const collectionTimes = (start: string | null | undefined, end: string | null | undefined, length: unknown): string[] => {
  const from = minutesOf(start);
  const to = minutesOf(end);
  const step = slotMinutes(length);
  if (from == null || to == null || to <= from) return [];
  const times: string[] = [];
  for (let at = from; at + step <= to; at += step) times.push(clock(at));
  return times;
};

/** "14:30" shown as "2:30 PM". */
export const timeLabel = (time: string | null | undefined): string => {
  const minutes = minutesOf(time);
  if (minutes == null) return time ?? "";
  const hours = Math.floor(minutes / 60);
  return `${hours % 12 || 12}:${pad(minutes % 60)} ${hours < 12 ? "AM" : "PM"}`;
};

/** "2:00 PM – 3:00 PM" for a slot of the lab's length. */
export const slotLabel = (time: string, length: unknown): string => {
  const start = minutesOf(time);
  return start == null ? time : `${timeLabel(time)} – ${timeLabel(clock(Math.min(start + slotMinutes(length), 23 * 60 + 59)))}`;
};

/** What the lab charges for coming to the patient; zero when it is free or switched off. */
export const collectionCharge = (lab: CollectionSettings | null | undefined): number =>
  lab?.home_collection_enabled ? Math.max(0, Math.round(Number(lab.home_collection_charge) || 0)) : 0;

/** Today's date and the minutes since midnight, in Pakistan time. */
export const pktNow = (now: Date = new Date()): { date: string; minutes: number } => {
  const shifted = new Date(now.getTime() + 5 * 60 * 60 * 1000);
  return {
    date: `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`,
    minutes: shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
  };
};

const asUtc = (date: string) => new Date(`${date}T00:00:00Z`);

export const weekdayOf = (date: string): string => WEEK_DAYS[(asUtc(date).getUTCDay() + 6) % 7];

/** "Mon, 29 Dec 2026". */
export const dayLabel = (date: string | null | undefined): string =>
  date && /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? asUtc(date).toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" })
    : date ?? "";

/** The times a lab still offers on a date: its own hours, minus times that are too soon or already passed. */
export const openTimes = (lab: CollectionSettings, date: string, now: Date = new Date()): string[] => {
  if (!lab.home_collection_enabled || !(lab.home_collection_days ?? []).includes(weekdayOf(date))) return [];
  const today = pktNow(now);
  if (date < today.date) return [];
  const times = collectionTimes(lab.home_collection_start, lab.home_collection_end, lab.home_collection_slot_minutes);
  return date === today.date ? times.filter((time) => (minutesOf(time) ?? 0) >= today.minutes + NOTICE_MINUTES) : times;
};

/** The dates a patient can pick: the lab's working days in the next two weeks that still have a time left. */
export const collectionDates = (lab: CollectionSettings, now: Date = new Date()): string[] => {
  const start = asUtc(pktNow(now).date);
  const dates: string[] = [];
  for (let offset = 0; offset < BOOKING_WINDOW_DAYS; offset += 1) {
    const day = new Date(start.getTime() + offset * 86_400_000);
    const date = `${day.getUTCFullYear()}-${pad(day.getUTCMonth() + 1)}-${pad(day.getUTCDate())}`;
    if (openTimes(lab, date, now).length) dates.push(date);
  }
  return dates;
};

/** What is still missing or wrong in a home collection request, in words for the patient; null when complete. */
export const collectionProblem = (lab: CollectionSettings, details: CollectionDetails, now: Date = new Date()): string | null => {
  if (!lab.home_collection_enabled) return "This lab is not offering home sample collection right now.";
  if (!details.patient_name.trim()) return "Enter the patient's name.";
  if (details.patient_phone.replace(/\D/g, "").length < 10) return "Enter a phone number the lab can call.";
  const age = Number(details.patient_age);
  if (!details.patient_age.trim() || !Number.isFinite(age) || age < 0 || age > 120) return "Enter the patient's age.";
  if (!details.patient_gender) return "Choose the patient's gender.";
  if (details.patient_address.trim().length < 10) return "Enter the full home address for the sample collection.";
  if (!details.collection_date) return "Choose a date for the sample collection.";
  if (!details.collection_time) return "Choose a time for the sample collection.";
  if (!openTimes(lab, details.collection_date, now).includes(details.collection_time)) {
    return "That time is no longer available. Please choose another time.";
  }
  return null;
};

/** What the patient pays in the end: the discounted tests plus the home collection charge, if any. */
export const amountDue = (order: { discounted_total?: unknown; home_collection_charge?: unknown; collection_type?: unknown }): number =>
  (Number(order.discounted_total) || 0) + (order.collection_type === "home" ? Math.max(0, Number(order.home_collection_charge) || 0) : 0);

/** Opens Google Maps with directions to the patient's saved position, or a search for the address. */
export const collectionMapLink = (order: { patient_lat?: unknown; patient_lng?: unknown; patient_address?: unknown }): string | null => {
  if (typeof order.patient_lat === "number" && typeof order.patient_lng === "number") {
    return `https://www.google.com/maps/dir/?api=1&destination=${order.patient_lat},${order.patient_lng}`;
  }
  return typeof order.patient_address === "string" && order.patient_address.trim()
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(order.patient_address)}`
    : null;
};
