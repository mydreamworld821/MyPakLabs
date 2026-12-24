import { formatSequence, nextSequence } from "@/lib/bookingStore";

const currentPrefix = () => {
  const now = new Date();
  const month = (now.getMonth() + 1).toString().padStart(2, "0");
  return `MPL-${now.getFullYear()}-${month}`;
};

const randomId = (prefix: string) => formatSequence(prefix, Math.floor(Math.random() * 99999) + 1);

/**
 * Generates a unique ID for lab orders, format MPL-YYYY-MM-NNNNN (e.g. MPL-2026-01-00001).
 * NNNNN is a running number kept in Firebase, shared by all users, that never repeats.
 */
export const generateLabId = async (): Promise<string> => {
  const prefix = currentPrefix();
  try {
    return formatSequence(prefix, await nextSequence(prefix));
  } catch (error) {
    console.error("Error generating lab ID:", error);
    return randomId(prefix);
  }
};

/** Random fallback ID; use generateLabId() for proper running numbers. */
export const generateLabIdSync = (): string => randomId(currentPrefix());

/** @deprecated Use generateLabId() instead. Kept for backward compatibility. */
export const getLabInitials = (labName: string): string =>
  labName
    .split(" ")
    .filter((word) => word.length > 0)
    .map((word) => word[0].toUpperCase())
    .join("");
