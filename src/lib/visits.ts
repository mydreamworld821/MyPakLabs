// Home-visit times, calendar links and reminders. All visit times are Pakistan Standard Time (UTC+5).

export type Visit = { date: string; time: string };
export const MAX_VISITS = 7;

/** Visit lengths a nurse can choose, in minutes. */
export const SLOT_LENGTHS = [30, 45, 60] as const;
export const slotLength = (minutes: unknown): number =>
  (SLOT_LENGTHS as readonly number[]).includes(Number(minutes)) ? Number(minutes) : 60;

const label = (minuteOfDay: number) => {
  const hour = Math.floor(minuteOfDay / 60);
  return `${String(hour % 12 === 0 ? 12 : hour % 12).padStart(2, "0")}:${String(minuteOfDay % 60).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
};

/** Every start time in 24 hours for a visit length: 48 for 30 minutes, 32 for 45, 24 for 60. */
export const slotTimes = (minutes: number): string[] => {
  const step = slotLength(minutes);
  return Array.from({ length: Math.floor(1440 / step) }, (_, i) => label(i * step));
};

/** Minutes after midnight for a time such as "08:30 PM", or null. */
export const minuteOfDay = (time: string): number | null => {
  const match = /(\d{1,2})(?::(\d{2}))?\s*(AM|PM)/i.exec(time || "");
  if (!match) return null;
  return ((Number(match[1]) % 12) + (match[3].toUpperCase() === "PM" ? 12 : 0)) * 60 + Number(match[2] ?? 0);
};

/** Whether a visit starting at `time` would run into one already booked. */
export const overlapsBooked = (
  time: string, minutes: number, booked: Array<{ time: string; minutes?: number | null }>,
): boolean => {
  const start = minuteOfDay(time);
  if (start === null) return false;
  return booked.some((other) => {
    const otherStart = minuteOfDay(other.time);
    return otherStart !== null && start < otherStart + slotLength(other.minutes) && otherStart < start + slotLength(minutes);
  });
};

export type Leave = { from: string; to: string; reason: string };
const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

/** The nurse's saved leave, cleaned up and in date order. */
export const leaveList = (leave: unknown): Leave[] =>
  (Array.isArray(leave) ? leave : [])
    .filter((item) => item && isDay(item.from) && isDay(item.to) && item.from <= item.to)
    .map((item) => ({ from: item.from, to: item.to, reason: String(item.reason || "").trim() }))
    .sort((a, b) => a.from.localeCompare(b.from));

/** The leave covering a date, or null when the nurse is working. */
export const leaveOn = (leave: unknown, date: string): Leave | null =>
  leaveList(leave).find((item) => item.from <= date && date <= item.to) ?? null;

/** Leave that is running now or still to come. */
export const upcomingLeave = (leave: unknown, today = pakistanToday()): Leave[] =>
  leaveList(leave).filter((item) => item.to >= today);

/** "20 Mar 2031" or "20 Mar 2031 – 23 Mar 2031". */
export const leaveLabel = (leave: Leave) => {
  const short = (date: string) => new Date(`${date}T12:00:00+05:00`).toLocaleDateString("en-GB", {
    day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Karachi",
  });
  return leave.from === leave.to ? short(leave.from) : `${short(leave.from)} – ${short(leave.to)}`;
};

/** The moment a visit starts. Also understands older shift labels such as "Morning (8AM-12PM)". */
export const visitStart = (date: string, time: string): Date | null => {
  const match = /(\d{1,2})(?::(\d{2}))?\s*(AM|PM)/i.exec(time || "");
  if (!match || !/^\d{4}-\d{2}-\d{2}$/.test(date || "")) return null;
  let hour = Number(match[1]) % 12;
  if (match[3].toUpperCase() === "PM") hour += 12;
  const start = new Date(`${date}T${String(hour).padStart(2, "0")}:${match[2] ?? "00"}:00+05:00`);
  return Number.isNaN(start.getTime()) ? null : start;
};

/** "Mon, 3 Feb 2031" for a YYYY-MM-DD date. */
export const visitDay = (date: string) => {
  const day = new Date(`${date}T12:00:00+05:00`);
  if (Number.isNaN(day.getTime())) return date;
  return day.toLocaleDateString("en-GB", {
    weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Karachi",
  });
};

/** Total for a request: the same offer for every visit. */
export const offerTotal = (pricePerVisit: number, visits: number) => pricePerVisit * visits;

/** Why a list of visits cannot be booked, or null when it can. */
export const visitsProblem = (visits: Visit[], now = new Date()): string | null => {
  if (visits.length === 0) return "Add at least one visit.";
  if (visits.length > MAX_VISITS) return `You can book up to ${MAX_VISITS} visits at once.`;
  const seen = new Set<string>();
  for (const visit of visits) {
    if (!visit.date || !visit.time) return "Choose a date and time for every visit.";
    const start = visitStart(visit.date, visit.time);
    if (!start) return "Choose a date and time for every visit.";
    if (start.getTime() <= now.getTime()) return "Visit times must be in the future.";
    const key = `${visit.date} ${visit.time}`;
    if (seen.has(key)) return "Two visits have the same date and time.";
    seen.add(key);
  }
  return null;
};

const stamp = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, "");

/** A link that opens Google Calendar with an event as long as the visit (one hour unless told otherwise). */
export const googleCalendarUrl = (event: {
  title: string; date: string; time: string; details?: string; location?: string; minutes?: number | null;
}): string | null => {
  const start = visitStart(event.date, event.time);
  if (!start) return null;
  const end = new Date(start.getTime() + slotLength(event.minutes) * 60 * 1000);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    dates: `${stamp(start)}/${stamp(end)}`,
    ctz: "Asia/Karachi",
  });
  if (event.details) params.set("details", event.details);
  if (event.location) params.set("location", event.location);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
};

export type Reminder = { key: string; id: string; kind: "soon" | "now"; minutes: number };

/**
 * Reminders that are due for accepted visits: one 30 minutes before, one when the visit starts.
 * `fired` holds the keys already shown, so each reminder appears once.
 */
export const dueReminders = (
  visits: Array<{ id: string; status: string; preferred_date: string; preferred_time: string }>,
  now: Date,
  fired: Set<string>,
): Reminder[] => {
  const due: Reminder[] = [];
  for (const visit of visits) {
    if (visit.status !== "confirmed") continue;
    const start = visitStart(visit.preferred_date, visit.preferred_time);
    if (!start) continue;
    const minutes = Math.round((start.getTime() - now.getTime()) / 60000);
    const kind = minutes <= 0 && minutes > -10 ? "now" : minutes > 0 && minutes <= 30 ? "soon" : null;
    if (!kind) continue;
    const key = `${visit.id}:${kind}`;
    if (!fired.has(key)) due.push({ key, id: visit.id, kind, minutes });
  }
  return due;
};

/** Today's calendar date in Pakistan, including when the browser is in another timezone. */
export const pakistanToday = (now = new Date()) => new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit",
}).format(now);

/**
 * Times a patient can book on a date: none while the nurse is on leave or on a day off,
 * otherwise the nurse's saved start times for their visit length. Understands legacy shift names.
 */
export const availableVisitTimes = (
  nurse: { available_days?: string[]; available_shifts?: string[]; slot_minutes?: number | null; leave_days?: unknown },
  date: string,
): string[] => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
  if (leaveOn(nurse.leave_days, date)) return [];
  const weekday = new Date(`${date}T12:00:00+05:00`).toLocaleDateString("en-GB", {
    weekday: "long", timeZone: "Asia/Karachi",
  });
  if (nurse.available_days && !nurse.available_days.includes(weekday)) return [];
  const times = slotTimes(slotLength(nurse.slot_minutes));
  if (!nurse.available_shifts) return times;
  return times.filter(time => {
    const hour = minuteOfDay(time)! / 60;
    return nurse.available_shifts!.some(shift => shift === time
      || (/^Morning/i.test(shift) && hour >= 8 && hour < 12)
      || (/^Evening/i.test(shift) && hour >= 12 && hour < 20)
      || (/^Night/i.test(shift) && hour >= 20 && hour < 23));
  });
};
