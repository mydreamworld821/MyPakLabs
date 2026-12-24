import { deleteDoc, doc, getDoc, runTransaction, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { withDefaults } from "@/lib/firestoreDb";

type Row = Record<string, any>;
type Result = { data: Row | null; error: Error | null };

export const SLOT_TAKEN = "This time slot is already booked. Please choose another time.";

/** One lock per provider, day and time; must match slotKey() in firebase/firestore.rules. */
export const slotKey = (providerId: string, day: string, time: string) =>
  `${providerId}_${day}_${time}`.replace(/\//g, "-");

/** Formats a running number the way booking IDs show it, for example 00042. */
export const formatSequence = (prefix: string, value: number) =>
  `${prefix}-${value.toString().padStart(5, "0")}`;

/** Returns the next running number for a booking ID prefix; never repeats. */
export const nextSequence = async (prefix: string): Promise<number> => {
  const ref = doc(db, "counters", prefix);
  return runTransaction(db, async (tx) => {
    const current = (await tx.get(ref)).data()?.value ?? 0;
    tx.set(ref, { value: current + 1 });
    return current + 1;
  });
};

const kinds = {
  appointment: {
    table: "appointments", slots: "appointment_slots", link: "appointment_id",
    provider: "doctor_id", day: "appointment_date", time: "appointment_time",
  },
  nurse: {
    table: "nurse_bookings", slots: "nurse_booking_slots", link: "booking_id",
    provider: "nurse_id", day: "preferred_date", time: "preferred_time",
  },
} as const;
type Kind = keyof typeof kinds;

const slotRef = (kind: Kind, row: Row) => {
  const k = kinds[kind];
  return doc(db, k.slots, slotKey(row[k.provider], row[k.day], row[k.time]));
};

/** Saves a booking together with its time lock, so one time can never be booked twice. */
const createWithSlot = async (kind: Kind, input: Row): Promise<Result> => {
  const k = kinds[kind];
  const row = withDefaults(k.table, input);
  const lock = slotRef(kind, row);
  try {
    if ((await getDoc(lock)).exists()) return { data: null, error: new Error(SLOT_TAKEN) };
    const batch = writeBatch(db);
    batch.set(doc(db, k.table, row.id), row);
    batch.set(lock, {
      [k.link]: row.id,
      [k.provider]: row[k.provider],
      patient_id: row.patient_id,
      created_at: row.created_at,
    });
    await batch.commit();
    return { data: row, error: null };
  } catch (error) {
    console.error(`Saving ${k.table} failed:`, error);
    // Someone else may have taken the time between the check and the save.
    const taken = await getDoc(lock).then((s) => s.exists()).catch(() => false);
    return { data: null, error: new Error(taken ? SLOT_TAKEN : "The booking could not be saved. Please try again.") };
  }
};

/** Cancels a booking and frees its time for other patients. */
const cancelWithSlot = async (kind: Kind, id: string, extra: Row = {}): Promise<{ error: Error | null }> => {
  const k = kinds[kind];
  try {
    const ref = doc(db, k.table, id);
    const row = (await getDoc(ref)).data();
    if (!row) throw new Error("Booking not found.");
    const now = new Date().toISOString();
    const lock = slotRef(kind, row);
    const held = await getDoc(lock);
    const batch = writeBatch(db);
    batch.update(ref, { status: "cancelled", cancelled_at: now, updated_at: now, ...extra });
    if (held.exists() && held.data()[k.link] === id) batch.delete(lock);
    await batch.commit();
    return { error: null };
  } catch (error) {
    console.error(`Cancelling ${k.table} failed:`, error);
    return { error: new Error("The booking could not be cancelled. Please try again.") };
  }
};

/** The visits a nurse already has booked on a day, among these start times, with each visit's length. */
export const takenNurseTimes = async (
  nurseId: string, day: string, times: string[],
): Promise<Array<{ time: string; minutes: number | null }>> => {
  const held = await Promise.all(
    times.map((time) =>
      getDoc(doc(db, kinds.nurse.slots, slotKey(nurseId, day, time)))
        .then((s) => (s.exists() ? { time, minutes: (s.data().duration_minutes as number) ?? null } : null))
        .catch(() => null)),
  );
  return held.filter(Boolean) as Array<{ time: string; minutes: number | null }>;
};

/**
 * Saves several nurse visits and their time locks in one write: either every visit is booked or none.
 * Each row is one visit; they share a group_id so both sides see them as one request.
 */
export const createNurseVisits = async (inputs: Row[]): Promise<{ data: Row[] | null; error: Error | null }> => {
  const k = kinds.nurse;
  const rows = inputs.map((input) => withDefaults(k.table, input));
  try {
    const taken = await Promise.all(rows.map((row) => getDoc(slotRef("nurse", row)).then((s) => s.exists())));
    const clash = rows.find((_, index) => taken[index]);
    if (clash) {
      return { data: null, error: new Error(`${clash[k.day]} at ${clash[k.time]} is already booked. Please choose another time.`) };
    }
    const batch = writeBatch(db);
    for (const row of rows) {
      batch.set(doc(db, k.table, row.id), row);
      batch.set(slotRef("nurse", row), {
        [k.link]: row.id,
        [k.provider]: row[k.provider],
        nurse_user_id: row.nurse_user_id ?? null,
        duration_minutes: row.duration_minutes ?? null,
        patient_id: row.patient_id,
        created_at: row.created_at,
      });
    }
    await batch.commit();
    return { data: rows, error: null };
  } catch (error) {
    console.error("Saving nurse visits failed:", error);
    const taken = await Promise.all(
      rows.map((row) => getDoc(slotRef("nurse", row)).then((s) => s.exists()).catch(() => false)),
    );
    return { data: null, error: new Error(taken.some(Boolean) ? SLOT_TAKEN : "The booking could not be saved. Please try again.") };
  }
};

/** Frees the time held by a booking that was cancelled by staff or its provider. */
export const releaseSlot = async (table: string, id: string) => {
  const kind = (Object.keys(kinds) as Kind[]).find((key) => kinds[key].table === table);
  if (!kind) return;
  try {
    const row = (await getDoc(doc(db, table, id))).data();
    if (!row) return;
    const lock = slotRef(kind, row);
    const held = await getDoc(lock);
    if (held.exists() && held.data()[kinds[kind].link] === id) await deleteDoc(lock);
  } catch (error) {
    console.error(`Releasing the time for ${table} ${id} failed:`, error);
  }
};

export const createAppointment = (row: Row) => createWithSlot("appointment", row);
export const createNurseBooking = (row: Row) => createWithSlot("nurse", row);
export const cancelAppointment = (id: string, reason: string | null) =>
  cancelWithSlot("appointment", id, { cancellation_reason: reason });
export const cancelNurseBooking = (id: string) => cancelWithSlot("nurse", id);
