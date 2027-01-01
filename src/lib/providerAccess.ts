import { collection, deleteDoc, doc, getDocs, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { adminDb } from "@/lib/adminDb";
import { accessChanges, type NurseAccessRow } from "../../supabase/functions/_shared/nurseAccessRule";

/**
 * Records which account runs an approved doctor profile, pharmacy or lab, so that account can
 * see and answer its own bookings. Only staff may write it (firebase/firestore.rules).
 */
export const syncProviderAccount = async (
  kind: "doctor" | "pharmacy" | "lab",
  providerId: string,
  userId: string | null | undefined,
  approved: boolean,
): Promise<{ error: Error | null }> => {
  try {
    const ref = doc(db, "provider_accounts", providerId);
    if (approved && userId) {
      await setDoc(ref, { id: providerId, kind, user_id: userId, updated_at: new Date().toISOString() });
    } else {
      await deleteDoc(ref);
    }
    return { error: null };
  } catch (error) {
    console.error("Saving provider access failed:", error);
    return { error: new Error("The status was saved, but booking access could not be updated. Please try again.") };
  }
};

/**
 * Records which account is an approved nurse, so that account can see live emergency requests
 * and send offers. Staff call this on every approval, suspension or rejection.
 */
export const syncNurseAccount = async (
  nurseId: string,
  userId: string | null | undefined,
  approved: boolean,
): Promise<{ error: Error | null }> => {
  if (!userId) return { error: approved ? new Error("This nurse has no account linked yet.") : null };
  try {
    const ref = doc(db, "nurse_accounts", userId);
    if (approved) {
      await setDoc(ref, { id: userId, nurse_id: nurseId, user_id: userId, updated_at: new Date().toISOString() });
    } else {
      await deleteDoc(ref);
    }
    return { error: null };
  } catch (error) {
    console.error("Saving nurse access failed:", error);
    return { error: new Error("The status was saved, but emergency access could not be updated. Please try again.") };
  }
};

/**
 * Makes emergency access match every nurse's record (approved and Live), writing only what is
 * missing or left over. Runs whenever staff open their area, so a nurse approved before access
 * records existed never waits for someone to re-save them.
 */
export const syncAllNurseAccounts = async (): Promise<void> => {
  try {
    const nurses: NurseAccessRow[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await adminDb.from("nurses").select("id, firebase_uid, status, is_active")
        .not("firebase_uid", "is", null).order("id").range(from, from + 999);
      if (error) throw error;
      nurses.push(...((data ?? []) as NurseAccessRow[]));
      if ((data ?? []).length < 1000) break;
    }
    const saved = (await getDocs(collection(db, "nurse_accounts"))).docs.map((entry) => entry.id);
    const changes = accessChanges(nurses, saved);
    await Promise.all([
      ...changes.grant.map((nurse) => syncNurseAccount(nurse.id, nurse.firebase_uid, true)),
      ...changes.remove.map((uid) => deleteDoc(doc(db, "nurse_accounts", uid))),
    ]);
  } catch (error) {
    console.error("Checking nurse emergency access failed:", error);
  }
};
