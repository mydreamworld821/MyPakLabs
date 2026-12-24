import { invokeFunction } from "@/lib/invokeFunction";

/** Bookings whose creation and status changes send a push notification. */
export const PUSH_TABLES = ["orders", "appointments", "nurse_bookings", "medicine_orders"];

/**
 * Tells the other people on a booking (patient, provider, staff) that it was made or changed.
 * The backend reads the saved booking and writes the alert itself; this never blocks or fails a booking.
 */
export const notifyBooking = async (table: string, ids: string | string[], event: "created" | "updated") => {
  try {
    const list = (Array.isArray(ids) ? ids : [ids]).filter(Boolean).slice(0, 7);
    if (!PUSH_TABLES.includes(table) || list.length === 0) return;
    const { error } = await invokeFunction("push-notify", { body: { action: "booking", table, ids: list, event } });
    if (error) console.warn("Booking push notification was not sent:", error.message);
  } catch (error) {
    console.warn("Booking push notification was not sent:", error);
  }
};
