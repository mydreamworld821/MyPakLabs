// Home-visit times, calendar links and reminders. All visit times are Pakistan Standard Time (UTC+5).

export type Visit = { date: string; time: string };
export const MAX_VISITS = 7;

/** Bookable start times, one hour apart, 8:00 AM to 10:00 PM. */
export const VISIT_TIMES: string[] = Array.from({ length: 15 }, (_, i) => {
  const hour = 8 + i;
  return `${String(hour % 12 === 0 ? 12 : hour % 12).padStart(2, "0")}:00 ${hour < 12 ? "AM" : "PM"}`;
});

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

/** A link that opens Google Calendar with a one-hour event for the visit. */
export const googleCalendarUrl = (event: {
  title: string; date: string; time: string; details?: string; location?: string;
}): string | null => {
  const start = visitStart(event.date, event.time);
  if (!start) return null;
  const end = new Date(start.getTime() + 60 * 60 * 1000);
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

/** Uses the nurse's saved weekly days and start times; understands legacy shift names. */
export const availableVisitTimes = (
  nurse: { available_days?: string[]; available_shifts?: string[] }, date: string,
): string[] => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
  const weekday = new Date(`${date}T12:00:00+05:00`).toLocaleDateString("en-GB", {
    weekday: "long", timeZone: "Asia/Karachi",
  });
  if (nurse.available_days && !nurse.available_days.includes(weekday)) return [];
  if (!nurse.available_shifts) return [...VISIT_TIMES];
  return VISIT_TIMES.filter(time => {
    const hour = visitStart(date, time)!.getUTCHours() + 5;
    return nurse.available_shifts!.some(shift => shift === time
      || (/^Morning/i.test(shift) && hour >= 8 && hour < 12)
      || (/^Evening/i.test(shift) && hour >= 12 && hour < 20)
      || (/^Night/i.test(shift) && hour >= 20));
  });
};
