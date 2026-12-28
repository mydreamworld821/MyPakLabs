import { invokeFunction } from "@/lib/invokeFunction";

/**
 * Emails the applicant the answer staff just saved (approved, rejected, suspended, or new remarks).
 * The backend reads the status and remarks from the saved record; this never blocks the review itself.
 */
export const sendDecisionEmail = async (kind: "doctor" | "nurse" | "pharmacy", id: string): Promise<void> => {
  try {
    const { error } = await invokeFunction("registration-email", { body: { action: "decision", kind, id } });
    if (error) console.warn("Decision email was not sent:", error.message);
  } catch (error) {
    console.warn("Decision email was not sent:", error);
  }
};
