// Verifies who is calling a backend function and what they are allowed to reach.
// Firebase Authentication is the only login authority; roles come only from
// Firebase-signed custom claims.
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5";

const FIREBASE_PROJECT_ID = "mypaklabs-4e035";
const firebaseKeys = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"),
);

export interface Caller {
  uid: string;
  email: string | null;
  isStaff: boolean;
  isAdmin: boolean;
  isModerator: boolean;
  /** The verified Firebase ID token, used to read the caller's own Firebase records. */
  token: string;
}

// deno-lint-ignore no-explicit-any
type Admin = any;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);
const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
export const isEmail = (value: unknown): value is string =>
  typeof value === "string" && value.length <= 254 && EMAIL.test(value);

export async function authenticate(req: Request): Promise<Caller | null> {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (token.split(".").length !== 3) return null;
  try {
    const { payload } = await jwtVerify(token, firebaseKeys, {
      issuer: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
      audience: FIREBASE_PROJECT_ID,
      algorithms: ["RS256"],
    });
    if (typeof payload.sub !== "string" || !payload.sub) return null;
    const email = typeof payload.email === "string" && payload.email_verified === true
      ? payload.email.toLowerCase()
      : null;
    const isAdmin = payload.admin === true;
    const isModerator = payload.moderator === true;
    return { uid: payload.sub, email, isStaff: isAdmin || isModerator, isAdmin, isModerator, token };
  } catch {
    return null;
  }
}

const ids = (rows: Array<Record<string, unknown>> | null | undefined, key: string): string[] =>
  [...new Set((rows ?? []).map((row) => row[key]).filter(isUuid))];

export async function providerIds(admin: Admin, uid: string) {
  if (!uid) return { doctorIds: [] as string[], nurseIds: [] as string[], storeIds: [] as string[] };
  // Matched on the Firebase account, so providers who joined with a new Google account are found too.
  const [doctors, nurses, stores] = await Promise.all([
    admin.from("doctors").select("id").eq("firebase_uid", uid),
    admin.from("nurses").select("id").eq("firebase_uid", uid),
    admin.from("medical_stores").select("id").eq("firebase_uid", uid),
  ]);
  return {
    doctorIds: ids(doctors.data, "id"),
    nurseIds: ids(nurses.data, "id"),
    storeIds: ids(stores.data, "id"),
  };
}

const exists = async (query: PromiseLike<{ data: unknown[] | null }>) => ((await query).data ?? []).length > 0;

/** True when the caller is the doctor, nurse or pharmacy of a booking made by this patient. */
export async function isProviderOfPatient(admin: Admin, uid: string, patientId: string): Promise<boolean> {
  if (!isUuid(uid) || !isUuid(patientId)) return false;
  const { doctorIds, nurseIds, storeIds } = await providerIds(admin, uid);
  const checks: Promise<boolean>[] = [];
  if (doctorIds.length) {
    checks.push(exists(admin.from("appointments").select("id").eq("patient_id", patientId).in("doctor_id", doctorIds).limit(1)));
  }
  if (nurseIds.length) {
    checks.push(exists(admin.from("nurse_bookings").select("id").eq("patient_id", patientId).in("nurse_id", nurseIds).limit(1)));
    checks.push(exists(admin.from("emergency_nursing_requests").select("id").eq("patient_id", patientId).in("accepted_nurse_id", nurseIds).limit(1)));
  }
  if (storeIds.length) {
    checks.push(exists(admin.from("medicine_orders").select("id").eq("user_id", patientId).in("store_id", storeIds).limit(1)));
  }
  return (await Promise.all(checks)).some(Boolean);
}

/**
 * True when the caller has a matching record in Firebase, where bookings are saved.
 * The read uses the caller's own token, so Firebase rules decide what they may see.
 */
async function inFirebase(token: string | undefined, table: string, filters: Record<string, string>): Promise<boolean> {
  if (!token) return false;
  try {
    const response = await fetch(
      `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/default/documents:runQuery`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: table }],
            where: {
              compositeFilter: {
                op: "AND",
                filters: Object.entries(filters).map(([field, value]) => ({
                  fieldFilter: { field: { fieldPath: field }, op: "EQUAL", value: { stringValue: value } },
                })),
              },
            },
            limit: 1,
          },
        }),
      },
    );
    if (!response.ok) return false;
    const rows = await response.json();
    return Array.isArray(rows) && rows.some((row) => row?.document);
  } catch {
    return false;
  }
}

/** True when the caller really has a booking with the provider a notification is about. */
export async function callerBookedProvider(
  admin: Admin,
  uid: string,
  data: { type?: string; doctorId?: string; nurseId?: string; storeId?: string },
  token?: string,
): Promise<boolean> {
  if (!isUuid(uid)) return false;
  switch (data.type) {
    case "doctor_appointment":
      return isUuid(data.doctorId) && (
        await inFirebase(token, "appointments", { patient_id: uid, doctor_id: data.doctorId }) ||
        await exists(admin.from("appointments").select("id").eq("patient_id", uid).eq("doctor_id", data.doctorId).limit(1)));
    case "nurse_booking":
      return isUuid(data.nurseId) && (
        await inFirebase(token, "nurse_bookings", { patient_id: uid, nurse_id: data.nurseId }) ||
        await exists(admin.from("nurse_bookings").select("id").eq("patient_id", uid).eq("nurse_id", data.nurseId).limit(1)));
    case "medicine_order":
      return isUuid(data.storeId) && (
        await inFirebase(token, "medicine_orders", { user_id: uid, store_id: data.storeId }) ||
        await exists(admin.from("medicine_orders").select("id").eq("user_id", uid).eq("store_id", data.storeId).limit(1)));
    case "emergency_request":
      return exists(admin.from("emergency_nursing_requests").select("id").eq("patient_id", uid).eq("status", "live").limit(1));
    default:
      return false;
  }
}

export async function emailOfUser(admin: Admin, userId: string): Promise<string | null> {
  if (!isUuid(userId)) return null;
  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error) return null;
  return data?.user?.email ?? null;
}

/** The only address a customer copy may go to: the caller's own, or the stored address of a patient the caller serves. */
export async function resolveCustomerEmail(
  admin: Admin,
  caller: Caller,
  body: { patientEmail?: unknown; patientUserId?: unknown },
): Promise<string | undefined> {
  const requested = typeof body.patientEmail === "string" ? body.patientEmail.trim().toLowerCase() : "";
  if (caller.isStaff) {
    // Staff confirmations go only to the patient's own account address, never to a typed-in one.
    if (!isUuid(body.patientUserId)) return undefined;
    const stored = (await emailOfUser(admin, body.patientUserId))?.toLowerCase();
    if (!stored || !isEmail(stored)) return undefined;
    return !requested || requested === stored ? stored : undefined;
  }
  if (requested && caller.email && requested === caller.email) return caller.email;
  if (isUuid(body.patientUserId) && await isProviderOfPatient(admin, caller.uid, body.patientUserId)) {
    return (await emailOfUser(admin, body.patientUserId)) ?? undefined;
  }
  return undefined;
}

/** Appointment details for a reminder, read from the database rather than the request. */
export async function loadReminder(admin: Admin, appointmentId: unknown) {
  if (!isUuid(appointmentId)) return null;
  const { data: apt } = await admin
    .from("appointments")
    .select("id, patient_id, doctor_id, appointment_date, appointment_time, consultation_type, status")
    .eq("id", appointmentId)
    .maybeSingle();
  if (!apt || apt.status === "cancelled" || apt.status === "completed") return null;
  const [{ data: doctor }, { data: profile }, patientEmail] = await Promise.all([
    admin.from("doctors").select("user_id, email, full_name").eq("id", apt.doctor_id).maybeSingle(),
    admin.from("profiles").select("full_name").eq("user_id", apt.patient_id).maybeSingle(),
    emailOfUser(admin, apt.patient_id),
  ]);
  return {
    patientId: apt.patient_id as string,
    doctorUserId: (doctor?.user_id ?? null) as string | null,
    patientEmail,
    doctorEmail: isEmail(doctor?.email) ? (doctor.email as string) : null,
    patientName: (profile?.full_name as string) || "Patient",
    doctorName: (doctor?.full_name as string) || "Doctor",
    appointmentDate: new Date(apt.appointment_date).toLocaleDateString("en-PK", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }),
    appointmentTime: apt.appointment_time as string,
    consultationType: apt.consultation_type as string,
  };
}

/** Accounts the caller has a booking, chat or emergency request with (plus the caller). */
export async function relatedUserIds(admin: Admin, uid: string): Promise<Set<string>> {
  const related = new Set<string>([uid]);
  if (!isUuid(uid)) return related;
  const { doctorIds, nurseIds, storeIds } = await providerIds(admin, uid);
  const add = (rows: Array<Record<string, unknown>> | null | undefined, key: string) =>
    ids(rows, key).forEach((id) => related.add(id));
  const usersOf = async (table: string, rowIds: string[]) => {
    if (rowIds.length) add((await admin.from(table).select("user_id").in("id", rowIds)).data, "user_id");
  };

  // As a patient: my doctors, nurses and pharmacies.
  const [myAppointments, myNurseBookings, myRequests, myMedicineOrders] = await Promise.all([
    admin.from("appointments").select("doctor_id").eq("patient_id", uid).limit(500),
    admin.from("nurse_bookings").select("nurse_id").eq("patient_id", uid).limit(500),
    admin.from("emergency_nursing_requests").select("id, status, accepted_nurse_id").eq("patient_id", uid).limit(200),
    admin.from("medicine_orders").select("store_id").eq("user_id", uid).limit(500),
  ]);
  const requestIds = ids(myRequests.data, "id");
  const offers = requestIds.length
    ? await admin.from("nurse_offers").select("nurse_id").in("request_id", requestIds)
    : { data: [] };
  await Promise.all([
    usersOf("doctors", ids(myAppointments.data, "doctor_id")),
    usersOf("nurses", [
      ...ids(myNurseBookings.data, "nurse_id"),
      ...ids(myRequests.data, "accepted_nurse_id"),
      ...ids(offers.data, "nurse_id"),
    ]),
    usersOf("medical_stores", ids(myMedicineOrders.data, "store_id")),
  ]);
  // A live emergency request may alert every approved nurse who takes emergencies.
  if ((myRequests.data ?? []).some((row: { status: string }) => row.status === "live")) {
    add(
      (await admin.from("nurses").select("user_id").eq("status", "approved").or("is_active.is.null,is_active.eq.true")).data,
      "user_id",
    );
  }

  // As a provider: my patients.
  const tasks: PromiseLike<unknown>[] = [];
  if (doctorIds.length) {
    tasks.push(admin.from("appointments").select("patient_id").in("doctor_id", doctorIds).limit(1000)
      .then((r: { data: Array<Record<string, unknown>> }) => add(r.data, "patient_id")));
  }
  if (nurseIds.length) {
    tasks.push(admin.from("nurse_bookings").select("patient_id").in("nurse_id", nurseIds).limit(1000)
      .then((r: { data: Array<Record<string, unknown>> }) => add(r.data, "patient_id")));
    tasks.push(admin.from("nurse_offers").select("emergency_nursing_requests(patient_id)").in("nurse_id", nurseIds).limit(1000)
      .then((r: { data: Array<{ emergency_nursing_requests: Record<string, unknown> | null }> | null }) =>
        add((r.data ?? []).map((row) => row.emergency_nursing_requests ?? {}), "patient_id")));
  }
  if (storeIds.length) {
    tasks.push(admin.from("medicine_orders").select("user_id").in("store_id", storeIds).limit(1000)
      .then((r: { data: Array<Record<string, unknown>> }) => add(r.data, "user_id")));
  }
  await Promise.all(tasks);
  return related;
}
