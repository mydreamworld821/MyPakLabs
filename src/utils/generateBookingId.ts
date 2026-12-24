import { formatSequence, nextSequence } from "@/lib/bookingStore";

/** Day of the month in Pakistan time (UTC+5), two digits. */
const pakistanDay = () => {
  const now = new Date();
  const utc = now.getTime() + now.getTimezoneOffset() * 60000;
  return new Date(utc + 5 * 60 * 60000).getDate().toString().padStart(2, "0");
};

/**
 * Generates a unique booking ID from a running number kept in Firebase.
 * Doctor: MPL-DD-DR-NNNNN, Nurse: MPL-DD-NS-NNNNN
 */
export const generateBookingUniqueId = async (type: "doctor" | "nurse"): Promise<string> => {
  const prefix = `MPL-${pakistanDay()}-${type === "doctor" ? "DR" : "NS"}`;
  try {
    return formatSequence(prefix, await nextSequence(prefix));
  } catch (error) {
    console.error("Error generating booking ID:", error);
    return formatSequence(prefix, Math.floor(Math.random() * 99999) + 1);
  }
};
