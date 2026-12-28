import { deleteDoc, doc, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";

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
