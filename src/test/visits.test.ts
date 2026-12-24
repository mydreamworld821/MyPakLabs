import { describe, expect, it } from "vitest";
import { availableVisitTimes, pakistanToday, dueReminders, googleCalendarUrl, offerTotal, VISIT_TIMES, visitStart, visitsProblem } from "@/lib/visits";

describe("nurse visits", () => {
  it("offers hourly times from 8 AM to 10 PM", () => {
    expect(VISIT_TIMES[0]).toBe("08:00 AM");
    expect(VISIT_TIMES[4]).toBe("12:00 PM");
    expect(VISIT_TIMES.at(-1)).toBe("10:00 PM");
  });
  it("reads visit times as Pakistan time", () => {
    expect(visitStart("2031-02-03", "10:00 AM")?.toISOString()).toBe("2031-02-03T05:00:00.000Z");
    expect(visitStart("2031-02-03", "12:00 PM")?.toISOString()).toBe("2031-02-03T07:00:00.000Z");
    expect(visitStart("2031-02-03", "Evening (5PM-9PM)")?.toISOString()).toBe("2031-02-03T12:00:00.000Z");
  });
  it("totals the offer over all visits", () => {
    expect(offerTotal(1500, 1)).toBe(1500);
    expect(offerTotal(1500, 4)).toBe(6000);
  });
  it("refuses past, repeated or incomplete visits", () => {
    const now = new Date("2031-02-01T00:00:00Z");
    expect(visitsProblem([{ date: "2031-02-03", time: "10:00 AM" }, { date: "2031-02-04", time: "10:00 AM" }], now)).toBeNull();
    expect(visitsProblem([{ date: "2031-01-03", time: "10:00 AM" }], now)).toBe("Visit times must be in the future.");
    expect(visitsProblem([{ date: "2031-02-03", time: "10:00 AM" }, { date: "2031-02-03", time: "10:00 AM" }], now))
      .toBe("Two visits have the same date and time.");
    expect(visitsProblem([{ date: "2031-02-03", time: "" }], now)).not.toBeNull();
    expect(visitsProblem([], now)).not.toBeNull();
  });
  it("builds a Google Calendar link for the visit hour", () => {
    const url = new URL(googleCalendarUrl({ title: "Home visit", date: "2031-02-03", time: "10:00 AM" })!);
    expect(url.searchParams.get("dates")).toBe("20310203T050000Z/20310203T060000Z");
    expect(url.searchParams.get("ctz")).toBe("Asia/Karachi");
  });
  it("reminds the nurse 30 minutes before and at the visit time, once each, only for accepted visits", () => {
    const visit = { id: "v1", status: "confirmed", preferred_date: "2031-02-03", preferred_time: "10:00 AM" };
    const fired = new Set<string>();
    expect(dueReminders([visit], new Date("2031-02-03T04:00:00Z"), fired)).toEqual([]);
    const soon = dueReminders([visit], new Date("2031-02-03T04:40:00Z"), fired);
    expect(soon.map((r) => r.kind)).toEqual(["soon"]);
    fired.add(soon[0].key);
    expect(dueReminders([visit], new Date("2031-02-03T04:45:00Z"), fired)).toEqual([]);
    expect(dueReminders([visit], new Date("2031-02-03T05:00:30Z"), fired).map((r) => r.kind)).toEqual(["now"]);
    expect(dueReminders([{ ...visit, status: "pending" }], new Date("2031-02-03T05:00:30Z"), new Set())).toEqual([]);
  });
});

describe("nurse availability", () => {
  it("shows only saved times on the nurse's available weekdays", () => {
    const nurse = { available_days: ["Monday"], available_shifts: ["10:00 AM", "04:00 PM"] };
    expect(availableVisitTimes(nurse, "2031-02-03")).toEqual(["10:00 AM", "04:00 PM"]);
    expect(availableVisitTimes(nurse, "2031-02-04")).toEqual([]);
    expect(availableVisitTimes({ available_shifts: [] }, "2031-02-03")).toEqual([]);
  });
  it("preserves older morning, evening and night schedules", () => {
    expect(availableVisitTimes({ available_shifts: ["Morning"] }, "2031-02-03")).toEqual(VISIT_TIMES.slice(0, 4));
    expect(availableVisitTimes({ available_shifts: ["Night"] }, "2031-02-03")).toEqual(["08:00 PM", "09:00 PM", "10:00 PM"]);
  });
  it("uses the Pakistan date rather than UTC at midnight", () => {
    expect(pakistanToday(new Date("2031-02-03T20:00:00Z"))).toBe("2031-02-04");
  });
});
