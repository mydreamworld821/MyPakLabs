import { describe, expect, it } from "vitest";
import { availableVisitTimes, pakistanToday, dueReminders, googleCalendarUrl, offerTotal, slotTimes, overlapsBooked, leaveOn, upcomingLeave, visitStart, visitsProblem } from "@/lib/visits";

describe("nurse visits", () => {
  it("covers 24 hours: 48 slots of 30 minutes, 32 of 45 and 24 of 60", () => {
    expect(slotTimes(30)).toHaveLength(48);
    expect(slotTimes(45)).toHaveLength(32);
    expect(slotTimes(60)).toHaveLength(24);
    expect(slotTimes(30).slice(0, 3)).toEqual(["12:00 AM", "12:30 AM", "01:00 AM"]);
    expect(slotTimes(45).slice(0, 3)).toEqual(["12:00 AM", "12:45 AM", "01:30 AM"]);
    expect(slotTimes(45).at(-1)).toBe("11:15 PM");
    expect(slotTimes(60).at(-1)).toBe("11:00 PM");
  });
  it("makes the calendar event as long as the visit", () => {
    const url = new URL(googleCalendarUrl({ title: "Home visit", date: "2031-02-03", time: "10:00 AM", minutes: 45 })!);
    expect(url.searchParams.get("dates")).toBe("20310203T050000Z/20310203T054500Z");
  });
  it("blocks a time that runs into a booked visit", () => {
    const booked = [{ time: "10:00 AM", minutes: 60 }];
    expect(overlapsBooked("10:30 AM", 30, booked)).toBe(true);
    expect(overlapsBooked("09:30 AM", 45, booked)).toBe(true);
    expect(overlapsBooked("11:00 AM", 30, booked)).toBe(false);
    expect(overlapsBooked("09:30 AM", 30, booked)).toBe(false);
    expect(overlapsBooked("10:30 AM", 30, [{ time: "10:00 AM", minutes: 30 }])).toBe(false);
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
    expect(availableVisitTimes({ available_shifts: ["Morning"] }, "2031-02-03")).toEqual(["08:00 AM", "09:00 AM", "10:00 AM", "11:00 AM"]);
    expect(availableVisitTimes({ available_shifts: ["Night"] }, "2031-02-03")).toEqual(["08:00 PM", "09:00 PM", "10:00 PM"]);
  });
  it("offers half-hour times to a nurse who chose 30-minute visits", () => {
    const nurse = { slot_minutes: 30, available_shifts: ["10:00 AM", "10:30 AM", "11:45 PM"] };
    expect(availableVisitTimes(nurse, "2031-02-03")).toEqual(["10:00 AM", "10:30 AM"]);
  });
  it("offers no times on leave dates and reports the reason", () => {
    const leave = [{ from: "2031-02-03", to: "2031-02-05", reason: "Eid" }];
    const nurse = { available_shifts: ["10:00 AM"], leave_days: leave };
    expect(availableVisitTimes(nurse, "2031-02-04")).toEqual([]);
    expect(availableVisitTimes(nurse, "2031-02-06")).toEqual(["10:00 AM"]);
    expect(leaveOn(leave, "2031-02-05")?.reason).toBe("Eid");
    expect(leaveOn(leave, "2031-02-06")).toBeNull();
    expect(upcomingLeave(leave, "2031-02-05")).toHaveLength(1);
    expect(upcomingLeave(leave, "2031-02-06")).toEqual([]);
  });
  it("uses the Pakistan date rather than UTC at midnight", () => {
    expect(pakistanToday(new Date("2031-02-03T20:00:00Z"))).toBe("2031-02-04");
  });
});
