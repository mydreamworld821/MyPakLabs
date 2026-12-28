import type { User } from "firebase/auth";
import { invokeFunction } from "@/lib/invokeFunction";

/** How long after creation an account is still announced; the backend applies the same limit itself. */
const NEW_ACCOUNT_WINDOW_MS = 48 * 60 * 60 * 1000;

export const isNewAccount = (creationTime: string | undefined, now = Date.now()): boolean => {
  const created = creationTime ? new Date(creationTime).getTime() : NaN;
  return Number.isFinite(created) && now - created >= 0 && now - created <= NEW_ACCOUNT_WINDOW_MS;
};

/**
 * Tells the backend about a first-time account so it can send the welcome email and the admin notice.
 * The backend checks the account's real creation time and sends each email only once.
 */
export async function announceRegistration(user: User): Promise<void> {
  const flag = `mpl-registered-${user.uid}`;
  try {
    if (!isNewAccount(user.metadata.creationTime) || localStorage.getItem(flag)) return;
    const { error } = await invokeFunction("registration-email", { body: { action: "registered" } });
    if (!error) localStorage.setItem(flag, "1");
  } catch {
    // Email problems never get in the way of signing in.
  }
}

/**
 * Remembers the signed-in person's verified email address for MyPakLabs announcements,
 * once per browser session. Never blocks sign-in; they can unsubscribe at /email-preferences.
 */
export const rememberContact = async (uid: string) => {
  const flag = `mpl-contact-${uid}`;
  try {
    if (sessionStorage.getItem(flag)) return;
    const { error } = await invokeFunction("marketing-link", { body: { action: "seen" } });
    if (!error) sessionStorage.setItem(flag, "1");
  } catch { /* never blocks sign-in */ }
};
