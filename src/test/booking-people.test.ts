import { describe, expect, it } from "vitest";
import { bookingPatient } from "@/lib/bookingPeople";
import { plainRow } from "@/lib/firestoreValues";

describe("who a doctor appointment is for", () => {
  it("shows the account holder's profile name when they book for themselves", () => {
    expect(bookingPatient({ patient_name: "Sara Khan", booked_by_name: "Sara Khan", patient_phone: "0300" }))
      .toEqual({ name: "Sara Khan", phone: "0300", bookedBy: null });
  });

  it("shows the other patient's name and who booked it", () => {
    expect(bookingPatient({ patient_name: "Ali Khan", booked_by_name: "Sara Khan" }))
      .toMatchObject({ name: "Ali Khan", bookedBy: "Sara Khan" });
  });

  it("reads the name and phone a mobile app booking keeps in its notes", () => {
    expect(bookingPatient({ notes: "Patient: Muhammad Aqib | Phone: 03167523434" }))
      .toEqual({ name: "Muhammad Aqib", phone: "03167523434", bookedBy: null });
  });
});

describe("records saved by the mobile app", () => {
  it("turns Firebase date objects into text dates", () => {
    const stamp = { toDate: () => new Date("2026-12-25T14:16:42.767Z") };
    expect(plainRow({ id: "a", created_at: stamp, tests: [{ at: stamp }], status: "pending" })).toEqual({
      id: "a", created_at: "2026-12-25T14:16:42.767Z", tests: [{ at: "2026-12-25T14:16:42.767Z" }], status: "pending",
    });
  });
});
