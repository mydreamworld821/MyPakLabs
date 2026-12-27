import { invokeFunction } from "@/lib/invokeFunction";

export type EmergencyEvent = "created" | "offer" | "counter" | "accepted" | "status";

/**
 * Tells the other side of an emergency request what just happened (new request, offer, counter offer,
 * accepted, started, finished). The backend reads the saved request and writes the alert itself;
 * this never blocks or fails the action.
 */
export const notifyEmergency = async (requestId: string, event: EmergencyEvent, offerId?: string) => {
  try {
    const { error } = await invokeFunction("push-notify", {
      body: { action: "emergency", id: requestId, event, ...(offerId ? { offerId } : {}) },
    });
    if (error) console.warn("Emergency push notification was not sent:", error.message);
  } catch (error) {
    console.warn("Emergency push notification was not sent:", error);
  }
};
