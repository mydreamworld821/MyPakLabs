import { deleteDoc, doc, getDoc, runTransaction, setDoc, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { withDefaults } from "@/lib/firestoreDb";
import { notifyBooking } from "@/lib/bookingPush";
import { supabase } from "@/integrations/supabase/client";
import { availableVisitTimes, leaveOn, overlapsBooked, slotLength, slotTimes, visitsProblem } from "@/lib/visits";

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
  // Lab bookings hold a time only when the patient asked for home sample collection.
  order: {
    table: "orders", slots: "lab_collection_slots", link: "order_id",
    provider: "lab_id", day: "collection_date", time: "collection_time",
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
    void notifyBooking(k.table, row.id, "created");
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
    void notifyBooking(k.table, id, "updated");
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
        .then((s) => (s.exists() ? { time, minutes: (s.data().duration_minutes as number) ?? null } : null))),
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
    const problem = visitsProblem(rows.map(row => ({ date: row.preferred_date, time: row.preferred_time })));
    if (problem) throw new Error(problem);
    if (rows.some(row => row.nurse_id !== rows[0].nurse_id)) throw new Error("Choose one nurse for this request.");
    // Never trust the profile that was loaded when the booking window first opened.
    const { data: nurse, error } = await supabase.from("public_nurses")
      .select("id, user_id, firebase_uid, status, is_active, available_days, available_shifts, slot_minutes, leave_days")
      .eq("id", rows[0].nurse_id).maybeSingle();
    if (error || !nurse) throw new Error("Availability could not be checked. Please try again.");
    if (nurse.status !== "approved" || nurse.is_active === false) throw new Error("This nurse is not accepting bookings.");
    for (const row of rows) {
      const leave = leaveOn(nurse.leave_days, row.preferred_date);
      if (leave) throw new Error(`The nurse is on leave on ${row.preferred_date}${leave.reason ? ` — ${leave.reason}` : ""}. Choose another date.`);
      if (!availableVisitTimes(nurse, row.preferred_date).includes(row.preferred_time)) {
        throw new Error("Choose a time within the nurse’s available days and hours.");
      }
      if (slotLength(row.duration_minutes) !== slotLength(nurse.slot_minutes)) {
        throw new Error("The nurse changed the visit length. Please reopen the booking window.");
      }
      row.duration_minutes = slotLength(nurse.slot_minutes);
      row.nurse_user_id = nurse.firebase_uid ?? nurse.user_id;
    }
    const allTimes = [...new Set([30, 45, 60].flatMap(slotTimes))];
    const days = [...new Set(rows.map(row => row.preferred_date))];
    // Read every potential overlapping start inside the transaction. Two simultaneous
    // requests, even with different start times, conflict and retry against the winner.
    await runTransaction(db, async tx => {
      const occupied = new Map<string, Array<{ time: string; minutes: number }>>();
      for (const day of days) {
        const snapshots = await Promise.all(allTimes.map(time =>
          tx.get(doc(db, k.slots, slotKey(rows[0].nurse_id, day, time)))));
        occupied.set(day, snapshots.flatMap((snapshot, index) => snapshot.exists()
          ? [{ time: allTimes[index], minutes: slotLength(snapshot.data().duration_minutes) }] : []));
      }
      for (const row of rows) {
        const day = occupied.get(row.preferred_date)!;
        if (overlapsBooked(row.preferred_time, row.duration_minutes, day)) throw new Error(SLOT_TAKEN);
        day.push({ time: row.preferred_time, minutes: row.duration_minutes });
      }
      for (const row of rows) {
        tx.set(doc(db, k.table, row.id), row);
        tx.set(slotRef("nurse", row), {
        [k.link]: row.id,
        [k.provider]: row[k.provider],
        nurse_user_id: row.nurse_user_id ?? null,
        duration_minutes: row.duration_minutes ?? null,
        patient_id: row.patient_id,
        created_at: row.created_at,
        });
      }
    });
    void notifyBooking(k.table, rows.map(row => row.id), "created");
    return { data: rows, error: null };
  } catch (error) {
    console.error("Saving nurse visits failed:", error);
    return { data: null, error: error instanceof Error ? error : new Error("The booking could not be saved. Please try again.") };
  }
};

/** Frees the time held by a booking that was cancelled by staff or its provider. */
export const releaseSlot = async (table: string, id: string) => {
  const kind = (Object.keys(kinds) as Kind[]).find((key) => kinds[key].table === table);
  if (!kind) return;
  try {
    const row = (await getDoc(doc(db, table, id))).data();
    if (!row) return;
    if (!row[kinds[kind].day] || !row[kinds[kind].time]) return;
    const lock = slotRef(kind, row);
    const held = await getDoc(lock);
    if (held.exists() && held.data()[kinds[kind].link] === id) await deleteDoc(lock);
  } catch (error) {
    console.error(`Releasing the time for ${table} ${id} failed:`, error);
  }
};

/** The home collection times of a lab that are already booked on a day, among these start times. */
export const takenCollectionTimes = async (labId: string, day: string, times: string[]): Promise<string[]> => {
  const held = await Promise.all(
    times.map((time) =>
      getDoc(doc(db, kinds.order.slots, slotKey(labId, day, time)))
        .then((snapshot) => (snapshot.exists() ? time : null))
        .catch(() => null)),
  );
  return held.filter(Boolean) as string[];
};

/**
 * Saves a lab booking. A home sample collection is saved together with a lock on its date and time,
 * so the same collection time of a lab can never be booked twice.
 */
export const createLabOrder = async (input: Row): Promise<Result> => {
  const row = withDefaults("orders", input);
  const ref = doc(db, "orders", row.id);
  if (row.collection_type !== "home") {
    try {
      await setDoc(ref, row);
      void notifyBooking("orders", row.id, "created");
      return { data: row, error: null };
    } catch (error) {
      console.error("Saving the lab booking failed:", error);
      return { data: null, error: new Error("The booking could not be saved. Please try again.") };
    }
  }
  const lock = slotRef("order", row);
  try {
    if ((await getDoc(lock)).exists()) return { data: null, error: new Error(SLOT_TAKEN) };
    const batch = writeBatch(db);
    batch.set(ref, row);
    batch.set(lock, { order_id: row.id, lab_id: row.lab_id, patient_id: row.user_id, created_at: row.created_at });
    await batch.commit();
    void notifyBooking("orders", row.id, "created");
    return { data: row, error: null };
  } catch (error) {
    console.error("Saving the home collection booking failed:", error);
    const taken = await getDoc(lock).then((snapshot) => snapshot.exists()).catch(() => false);
    return { data: null, error: new Error(taken ? SLOT_TAKEN : "The booking could not be saved. Please try again.") };
  }
};

export const createAppointment = (row: Row) => createWithSlot("appointment", row);
export const createNurseBooking = async (row: Row): Promise<Result> => {
  const result = await createNurseVisits([row]);
  return { data: result.data?.[0] ?? null, error: result.error };
};
export const cancelAppointment = (id: string, reason: string | null) =>
  cancelWithSlot("appointment", id, { cancellation_reason: reason });
export const cancelNurseBooking = (id: string) => cancelWithSlot("nurse", id);
