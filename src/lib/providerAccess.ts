import { deleteDoc, doc, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";

/**
 * Records which account runs an approved doctor profile or pharmacy, so that account can
 * see and answer its own bookings. Only staff may write it (firebase/firestore.rules).
 */
export const syncProviderAccount = async (
  kind: "doctor" | "pharmacy",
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
