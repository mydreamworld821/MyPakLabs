import { beforeEach, expect, it, vi } from "vitest";
import { createNurseVisits, createNurseBooking, cancelNurseBooking, SLOT_TAKEN, slotKey } from "@/lib/bookingStore";

const state = vi.hoisted(() => ({ records: new Map<string, any>(), nurse: {} as any, failRead: false, writes: 0 }));
vi.mock("@/lib/firebase", () => ({ db: {}, auth: {}, storage: {} }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => ({ select: () => ({ eq: () => ({
  maybeSingle: async () => ({ data: state.nurse, error: null }),
}) }) }) } }));
vi.mock("firebase/firestore", async importOriginal => ({
  ...await importOriginal<any>(),
  doc: (_db: unknown, table: string, id: string) => `${table}/${id}`,
  getDoc: async (ref: string) => ({ exists: () => state.records.has(ref), data: () => state.records.get(ref) }),
  runTransaction: async (_db: unknown, callback: any) => {
    const pending: Array<[string, any]> = [];
    const result = await callback({
      get: async (ref: string) => {
        if (state.failRead) throw new Error("Read unavailable");
        return { exists: () => state.records.has(ref), data: () => state.records.get(ref) };
      },
      set: (ref: string, data: any) => pending.push([ref, data]),
    });
    for (const [ref, data] of pending) { state.records.set(ref, data); state.writes++; }
    return result;
  },
  writeBatch: () => {
    const pending: Array<() => void> = [];
    return {
      update: (ref: string, data: any) => pending.push(() => state.records.set(ref, { ...state.records.get(ref), ...data })),
      delete: (ref: string) => pending.push(() => state.records.delete(ref)),
      commit: async () => pending.forEach(fn => fn()),
    };
  },
}));

const visit = (time = "10:00 AM", date = "2031-02-03") => ({
  nurse_id: "n1", nurse_user_id: "nurse-user", patient_id: "patient", preferred_date: date,
  preferred_time: time, duration_minutes: 30, patient_name: "Patient", patient_phone: "03001234567",
});
beforeEach(() => {
  state.records.clear(); state.writes = 0; state.failRead = false;
  state.nurse = { id: "n1", user_id: "nurse-user", status: "approved", slot_minutes: 30,
    available_days: ["Monday", "Tuesday"], available_shifts: ["10:00 AM", "10:30 AM", "11:00 AM"], leave_days: [] };
});
it("blocks newly saved leave even if the patient opened the form earlier", async () => {
  state.nurse.leave_days = [{ from: "2031-02-03", to: "2031-02-04", reason: "Eid" }];
  const result = await createNurseVisits([visit()]);
  expect(result.error?.message).toContain("Eid"); expect(state.writes).toBe(0);
});
it("blocks a weekly day off", async () => {
  expect((await createNurseVisits([visit("10:00 AM", "2031-02-05")])).error?.message).toContain("available days");
  expect(state.writes).toBe(0);
});
it("blocks an unselected time", async () => {
  expect((await createNurseBooking(visit("11:30 AM"))).error?.message).toContain("available days");
  expect(state.writes).toBe(0);
});
it("locks booked date/time and prevents a second booking", async () => {
  expect((await createNurseVisits([visit()])).error).toBeNull();
  expect((await createNurseVisits([visit()])).error?.message).toBe(SLOT_TAKEN);
  expect(state.writes).toBe(2);
});
it("blocks overlap after the nurse changes visit length", async () => {
  state.records.set(`nurse_booking_slots/${slotKey("n1", "2031-02-03", "10:00 AM")}`, { duration_minutes: 60 });
  expect((await createNurseVisits([visit("10:30 AM")])).error?.message).toBe(SLOT_TAKEN);
  expect((await createNurseVisits([visit("11:00 AM")])).error).toBeNull();
});
it("rejects the entire multi-date request when one visit conflicts", async () => {
  state.records.set(`nurse_booking_slots/${slotKey("n1", "2031-02-04", "10:00 AM")}`, { duration_minutes: 60 });
  expect((await createNurseVisits([visit(), visit("10:30 AM", "2031-02-04")])).error?.message).toBe(SLOT_TAKEN);
  expect(state.writes).toBe(0);
});
it("fails closed when booked times cannot be read", async () => {
  state.failRead = true;
  expect((await createNurseVisits([visit()])).error).not.toBeNull(); expect(state.writes).toBe(0);
});
it("releases a cancelled booking so the date and time can be booked again", async () => {
  const result = await createNurseBooking(visit());
  expect(result.error).toBeNull();
  expect((await cancelNurseBooking(result.data!.id)).error).toBeNull();
  expect((await createNurseBooking(visit())).error).toBeNull();
});