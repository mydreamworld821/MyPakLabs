import { describe, expect, it } from "vitest";
import { amountDue, collectionCharge, collectionDates, collectionProblem, collectionTimes, openTimes, slotLabel } from "@/lib/labCollection";

const lab = {
  home_collection_enabled: true, home_collection_charge: 300,
  home_collection_days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  home_collection_start: "09:00", home_collection_end: "12:00", home_collection_slot_minutes: 60,
};
// Monday 28 Dec 2026, 10:30 in Pakistan.
const now = new Date("2026-12-28T05:30:00Z");

describe("home sample collection times", () => {
  it("offers the lab's own hours in slots of the lab's length", () => {
    expect(collectionTimes("09:00", "12:00", 60)).toEqual(["09:00", "10:00", "11:00"]);
    expect(collectionTimes("09:00", "10:30", 45)).toEqual(["09:00", "09:45"]);
    expect(collectionTimes("17:00", "09:00", 60)).toEqual([]);
    expect(slotLabel("14:00", 60)).toBe("2:00 PM – 3:00 PM");
  });

  it("only offers the lab's days, and no time that has passed or starts within the hour", () => {
    expect(openTimes(lab, "2026-12-28", now)).toEqual([]);
    expect(openTimes(lab, "2026-12-29", now)).toEqual(["09:00", "10:00", "11:00"]);
    expect(openTimes(lab, "2027-01-03", now)).toEqual([]); // Sunday
    expect(openTimes({ ...lab, home_collection_enabled: false }, "2026-12-29", now)).toEqual([]);
    expect(collectionDates(lab, now)[0]).toBe("2026-12-29");
    expect(collectionDates(lab, now)).not.toContain("2027-01-03");
  });

  it("adds the lab's charge, which may be zero, only to home collection bookings", () => {
    expect(collectionCharge(lab)).toBe(300);
    expect(collectionCharge({ ...lab, home_collection_charge: 0 })).toBe(0);
    expect(collectionCharge({ ...lab, home_collection_enabled: false })).toBe(0);
    expect(amountDue({ discounted_total: 800, home_collection_charge: 300, collection_type: "home" })).toBe(1100);
    expect(amountDue({ discounted_total: 800, home_collection_charge: 300, collection_type: "visit" })).toBe(800);
    expect(amountDue({ discounted_total: 800 })).toBe(800);
  });

  it("asks for the patient's name, phone, age, gender, address, date and time", () => {
    const full = {
      patient_name: "Ali Khan", patient_phone: "03001234567", patient_age: "32", patient_gender: "male",
      patient_address: "House 12, Street 4, G-9, Islamabad", patient_lat: null, patient_lng: null,
      collection_date: "2026-12-29", collection_time: "10:00",
    };
    expect(collectionProblem(lab, full, now)).toBeNull();
    expect(collectionProblem(lab, { ...full, patient_name: " " }, now)).toMatch(/name/);
    expect(collectionProblem(lab, { ...full, patient_age: "" }, now)).toMatch(/age/);
    expect(collectionProblem(lab, { ...full, patient_gender: "" }, now)).toMatch(/gender/);
    expect(collectionProblem(lab, { ...full, patient_address: "G-9" }, now)).toMatch(/address/);
    expect(collectionProblem(lab, { ...full, collection_time: "15:00" }, now)).toMatch(/no longer available/);
  });
});
