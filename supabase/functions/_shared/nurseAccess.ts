// Keeps Firestore `nurse_accounts/{uid}` (what the access rules read) equal to the nurse's record:
// approved and Live means the record exists. Written with the service account, so a nurse never
// depends on a staff browser having saved it.
import { DOCUMENTS, serviceToken } from "./bookings/links.ts";
import { accessChanges, type NurseAccessRow, takesEmergencies } from "./nurseAccessRule.ts";

// deno-lint-ignore no-explicit-any
type Admin = any;

const path = (uid: string) => `${DOCUMENTS}/nurse_accounts/${encodeURIComponent(uid)}`;

async function grant(token: string, nurse: NurseAccessRow): Promise<boolean> {
  const uid = nurse.firebase_uid as string;
  const text = (value: string) => ({ stringValue: value });
  const response = await fetch(path(uid), {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ fields: { id: text(uid), nurse_id: text(nurse.id), user_id: text(uid), updated_at: text(new Date().toISOString()) } }),
  });
  if (!response.ok) console.error(`Saving nurse access failed [${response.status}]: ${await response.text()}`);
  return response.ok;
}

async function remove(token: string, uid: string): Promise<boolean> {
  const response = await fetch(path(uid), { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) console.error(`Removing nurse access failed [${response.status}]: ${await response.text()}`);
  return response.ok;
}

/** Makes one nurse's access match their record. Returns whether they take emergencies now. */
export async function syncNurseAccess(nurse: NurseAccessRow): Promise<boolean> {
  const allowed = takesEmergencies(nurse);
  if (!nurse.firebase_uid) return false;
  const token = await serviceToken();
  if (!token) return false;
  return allowed ? await grant(token, nurse) : (await remove(token, nurse.firebase_uid), false);
}

/** Makes every nurse's access match their record; only writes what is missing or left over. */
export async function syncAllNurseAccess(admin: Admin): Promise<{ granted: number; removed: number; failed: number } | null> {
  const token = await serviceToken();
  if (!token) return null;
  const { data, error } = await admin.from("nurses").select("id, firebase_uid, status, is_active")
    .not("firebase_uid", "is", null).order("id").limit(1000);
  if (error) {
    console.error("Reading nurses failed:", error.message);
    return null;
  }
  const saved: string[] = [];
  let page = "";
  do {
    const response = await fetch(`${DOCUMENTS}/nurse_accounts?pageSize=300&mask.fieldPaths=nurse_id${page ? `&pageToken=${encodeURIComponent(page)}` : ""}`,
      { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) {
      console.error(`Listing nurse access failed [${response.status}]: ${await response.text()}`);
      return null;
    }
    const body = await response.json();
    for (const document of body.documents ?? []) saved.push(decodeURIComponent(String(document.name).split("/").pop() ?? ""));
    page = body.nextPageToken ?? "";
  } while (page);

  const changes = accessChanges((data ?? []) as NurseAccessRow[], saved);
  const results = await Promise.all([
    ...changes.grant.map((nurse) => grant(token, nurse)),
    ...changes.remove.map((uid) => remove(token, uid)),
  ]);
  return { granted: changes.grant.length, removed: changes.remove.length, failed: results.filter((ok) => !ok).length };
}
