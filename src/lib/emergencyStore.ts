import {
  collection, doc, getDoc, onSnapshot, query, setDoc, updateDoc, where, writeBatch,
  type QueryConstraint,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { plainRow } from "@/lib/firestoreValues";
import { notifyEmergency } from "@/lib/emergencyPush";

/**
 * Emergency nursing lives in Firebase: the patient's request, each nurse's offer and the
 * nurse's live position. Who may read or change what is decided by firebase/firestore.rules.
 */
type Row = Record<string, any>;
export type OfferChange = { row: Row; before: Row | null; type: "added" | "modified" | "removed" };

const REQUESTS = "emergency_nursing_requests";
const OFFERS = "nurse_offers";
const TRACKING = "nurse_emergency_tracking";
const now = () => new Date().toISOString();
const fail = (error: unknown): Error => {
  const code = (error as { code?: string })?.code;
  if (code === "permission-denied") return new Error("You don't have permission to do this.");
  if (code === "unavailable") return new Error("You appear to be offline. Please try again.");
  return error instanceof Error ? error : new Error("Something went wrong. Please try again.");
};
const attempt = async (work: () => Promise<unknown>): Promise<{ error: Error | null }> => {
  try { await work(); return { error: null }; } catch (error) {
    console.error("Emergency nursing update failed:", error);
    return { error: fail(error) };
  }
};

/** One offer per nurse on a request. */
export const offerId = (requestId: string, nurseId: string) => `${requestId}_${nurseId}`;

/** A whole rupee amount between 1 and 1,000,000, or null when the text is not one. */
export const priceFrom = (value: unknown): number | null => {
  const amount = typeof value === "number" ? value : parseInt(String(value ?? "").trim(), 10);
  return Number.isInteger(amount) && amount > 0 && amount <= 1_000_000 ? amount : null;
};

/** Newest first. */
export const newestFirst = (rows: Row[]) =>
  [...rows].sort((a, b) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")));

const watch = (
  table: string,
  constraints: QueryConstraint[],
  onRows: (rows: Row[], changes: OfferChange[]) => void,
  onError?: (error: Error) => void,
) => {
  const seen = new Map<string, Row>();
  let first = true;
  return onSnapshot(
    query(collection(db, table), ...constraints),
    (snapshot) => {
      const changes: OfferChange[] = [];
      snapshot.docChanges().forEach((change) => {
        const row = plainRow({ id: change.doc.id, ...change.doc.data() } as Row);
        const before = seen.get(row.id) ?? null;
        if (change.type === "removed") seen.delete(row.id); else seen.set(row.id, row);
        // What was already there when the screen opened is not news.
        if (!first) changes.push({ row, before, type: change.type });
      });
      first = false;
      onRows(newestFirst([...seen.values()]), changes);
    },
    (error) => {
      console.error(`Live updates for ${table} stopped:`, error);
      onError?.(fail(error));
    },
  );
};

// ---------- Patient ----------

export interface NewEmergencyRequest {
  patient_name: string;
  patient_phone: string;
  location_lat: number;
  location_lng: number;
  location_address: string;
  house_address: string;
  city: string;
  services_needed: string[];
  urgency: "critical" | "within_1_hour" | "scheduled";
  patient_offer_price: number | null;
  notes: string;
}

/** Saves a live request and alerts the nurses who take emergencies. */
export const createEmergencyRequest = async (
  patientUid: string,
  details: NewEmergencyRequest,
): Promise<{ id: string | null; error: Error | null }> => {
  const id = crypto.randomUUID();
  const { error } = await attempt(() => setDoc(doc(db, REQUESTS, id), {
    ...details,
    id,
    patient_id: patientUid,
    status: "live",
    accepted_offer_id: null,
    accepted_nurse_id: null,
    accepted_nurse_user_id: null,
    created_at: now(),
    updated_at: now(),
  }));
  if (error) return { id: null, error };
  void notifyEmergency(id, "created");
  return { id, error: null };
};

/** Follows one request; `null` when it does not exist or may no longer be seen. */
export const watchRequest = (id: string, onChange: (row: Row | null) => void) =>
  onSnapshot(
    doc(db, REQUESTS, id),
    (snap) => onChange(snap.exists() ? plainRow({ id: snap.id, ...snap.data() } as Row) : null),
    (error) => { console.error("Live updates for the request stopped:", error); onChange(null); },
  );

/** The offers nurses sent on one of the patient's requests. */
export const watchRequestOffers = (requestId: string, patientUid: string, onRows: (rows: Row[]) => void) =>
  watch(OFFERS, [where("request_id", "==", requestId), where("patient_id", "==", patientUid)], (rows) => onRows(rows));

/** Every offer on any of the patient's requests, with what changed since the last update. */
export const watchPatientOffers = (patientUid: string, onRows: (rows: Row[], changes: OfferChange[]) => void) =>
  watch(OFFERS, [where("patient_id", "==", patientUid)], onRows);

/** Where the nurse on the way is right now. */
export const watchTracking = (requestId: string, onChange: (row: Row | null) => void) =>
  onSnapshot(
    doc(db, TRACKING, requestId),
    (snap) => onChange(snap.exists() ? plainRow({ id: snap.id, ...snap.data() } as Row) : null),
    (error) => console.error("Live tracking stopped:", error),
  );

/** The patient proposes another price to one nurse. */
export const counterOffer = async (offer: Row, price: number) => {
  const result = await attempt(() => updateDoc(doc(db, OFFERS, offer.id), {
    patient_counter_price: price, status: "countered", updated_at: now(),
  }));
  if (!result.error) void notifyEmergency(offer.request_id, "counter", offer.id);
  return result;
};

/** The patient picks one nurse: that offer wins, the others close, the request stops being live. All in one write. */
export const acceptOffer = async (requestId: string, offer: Row, allOffers: Row[]) => {
  const result = await attempt(async () => {
    const batch = writeBatch(db);
    const stamp = now();
    batch.update(doc(db, OFFERS, offer.id), { status: "accepted", updated_at: stamp });
    for (const other of allOffers) {
      if (other.id !== offer.id && ["pending", "countered"].includes(other.status)) {
        batch.update(doc(db, OFFERS, other.id), { status: "rejected", updated_at: stamp });
      }
    }
    batch.update(doc(db, REQUESTS, requestId), {
      status: "accepted",
      accepted_offer_id: offer.id,
      accepted_nurse_id: offer.nurse_id,
      accepted_nurse_user_id: offer.nurse_user_id,
      updated_at: stamp,
    });
    await batch.commit();
  });
  if (!result.error) void notifyEmergency(requestId, "accepted");
  return result;
};

export const cancelRequest = async (requestId: string) => {
  const result = await attempt(() => updateDoc(doc(db, REQUESTS, requestId), {
    status: "cancelled", cancelled_at: now(), updated_at: now(),
  }));
  if (!result.error) void notifyEmergency(requestId, "status");
  return result;
};

export const rateRequest = (requestId: string, rating: number, review: string, tip: number | null) =>
  attempt(() => updateDoc(doc(db, REQUESTS, requestId), {
    patient_rating: rating, patient_review: review, tip_amount: tip, updated_at: now(),
  }));

// ---------- Nurse ----------

/** Requests still waiting for a nurse; only approved nurses may follow them. */
export const watchLiveRequests = (
  onRows: (rows: Row[], added: Row[]) => void,
  onError?: (error: Error) => void,
) =>
  watch(REQUESTS, [where("status", "==", "live")], (rows, changes) =>
    onRows(rows, changes.filter((c) => c.type === "added").map((c) => c.row)), onError);

/** The nurse's own offers, with what changed since the last update. */
export const watchNurseOffers = (nurseUid: string, onRows: (rows: Row[], changes: OfferChange[]) => void) =>
  watch(OFFERS, [where("nurse_user_id", "==", nurseUid)], onRows);

/** Requests whose patient chose this nurse. */
export const watchNurseJobs = (nurseUid: string, onRows: (rows: Row[]) => void) =>
  watch(REQUESTS, [where("accepted_nurse_user_id", "==", nurseUid)], (rows) => onRows(rows));

export interface OfferInput {
  price: number;
  etaMinutes: number;
  message?: string | null;
  lat?: number | null;
  lng?: number | null;
  distanceKm?: number | null;
}

/** Sends the nurse's offer, or replaces the one already sent (also how a nurse answers a counter offer). */
export const sendOffer = async (request: Row, nurse: Row, nurseUid: string, input: OfferInput) => {
  const id = offerId(request.id, nurse.id);
  const terms = {
    offered_price: input.price,
    eta_minutes: input.etaMinutes,
    message: input.message || null,
    nurse_lat: input.lat ?? null,
    nurse_lng: input.lng ?? null,
    distance_km: input.distanceKm == null ? null : Math.round(input.distanceKm * 100) / 100,
    status: "pending",
    patient_counter_price: null,
    updated_at: now(),
  };
  const result = await attempt(async () => {
    const ref = doc(db, OFFERS, id);
    if ((await getDoc(ref)).exists()) return updateDoc(ref, terms);
    return setDoc(ref, {
      ...terms,
      id,
      request_id: request.id,
      patient_id: request.patient_id,
      patient_name: request.patient_name ?? "Patient",
      nurse_id: nurse.id,
      nurse_user_id: nurseUid,
      nurse_name: nurse.full_name ?? "Nurse",
      nurse_photo_url: nurse.photo_url ?? null,
      nurse_qualification: nurse.qualification ?? null,
      nurse_experience_years: nurse.experience_years ?? null,
      nurse_rating: nurse.rating ?? null,
      nurse_review_count: nurse.review_count ?? null,
      nurse_phone: nurse.phone ?? null,
      created_at: now(),
    });
  });
  if (!result.error) void notifyEmergency(request.id, "offer");
  return result;
};

/** The nurse answers a counter offer with a price: the patient's own, or a new one. */
export const answerCounter = async (offer: Row, price: number) => {
  const result = await attempt(() => updateDoc(doc(db, OFFERS, offer.id), {
    offered_price: price, patient_counter_price: null, status: "pending", updated_at: now(),
  }));
  if (!result.error) void notifyEmergency(offer.request_id, "offer");
  return result;
};

/** One offer, when the signed-in person is on either side of it. */
export const readOffer = async (id: string): Promise<Row | null> => {
  try {
    const snap = await getDoc(doc(db, OFFERS, id));
    return snap.exists() ? plainRow({ id: snap.id, ...snap.data() } as Row) : null;
  } catch (error) {
    console.error("Reading the offer failed:", error);
    return null;
  }
};

/** Saves where the chosen nurse is and how far along the visit is. */
export const saveTracking = (request: Row, nurseId: string, nurseUid: string, patch: Row) =>
  attempt(() => setDoc(doc(db, TRACKING, request.id), {
    id: request.id,
    request_id: request.id,
    nurse_id: nurseId,
    nurse_user_id: nurseUid,
    patient_id: request.patient_id,
    ...patch,
    updated_at: now(),
  }, { merge: true }));

/** The chosen nurse starts or finishes the visit. */
export const setJobStatus = async (requestId: string, status: "in_progress" | "completed") => {
  const result = await attempt(() => updateDoc(doc(db, REQUESTS, requestId), {
    status, ...(status === "completed" ? { completed_at: now() } : {}), updated_at: now(),
  }));
  if (!result.error) void notifyEmergency(requestId, "status");
  return result;
};
