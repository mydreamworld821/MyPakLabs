// What a push alert may say when the sender is not staff.
// The wording is fixed here; nothing the sender types reaches another person's device.

export interface Alert {
  title: string;
  body: string;
  data: Record<string, string>;
}

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const ID_KEYS = ["entityId", "roomId", "requestId", "appointmentId"] as const;
const CHAT_BODY: Record<string, string> = {
  text: "You have a new message.",
  image: "📷 Photo",
  voice: "🎤 Voice message",
};
const URGENCY_TITLE: Record<string, string> = {
  critical: "🚨 CRITICAL - New Emergency Request",
  within_1_hour: "⏰ URGENT - New Emergency Request",
  scheduled: "📅 Scheduled - New Emergency Request",
};

/** Builds the alert for a non-staff sender from the kind of alert and its ids only. */
export function memberAlert(input: Record<string, string> | undefined): Alert | null {
  const given = input ?? {};
  const data: Record<string, string> = {};
  for (const key of ID_KEYS) {
    if (ID.test(given[key] ?? "")) data[key] = given[key];
  }

  switch (given.type) {
    case "chat": {
      const room = data.roomId ?? data.entityId;
      if (!room) return null;
      const messageType = given.messageType in CHAT_BODY ? given.messageType : "text";
      return {
        title: "New message on MyPakLabs",
        body: CHAT_BODY[messageType],
        data: { ...data, type: "chat", roomId: room, messageType, priority: "high", url: `/chat/${room}` },
      };
    }
    case "emergency":
    case "emergency_request": {
      const urgency = given.urgency in URGENCY_TITLE ? given.urgency : "";
      return {
        title: URGENCY_TITLE[urgency] ?? "New Emergency Request",
        body: "A patient needs a nurse. Open the emergency feed to see the details.",
        data: {
          ...data,
          type: given.type,
          ...(urgency ? { urgency } : {}),
          priority: "critical",
          url: "/nurse-emergency-feed",
        },
      };
    }
    case "appointment":
      return {
        title: "Booking update",
        body: "Open My Bookings to see the latest on your booking.",
        data: { ...data, type: "appointment", priority: "normal", url: "/my-bookings" },
      };
    default:
      return null;
  }
}

/** A link inside this app ("/my-bookings"), or null when it points anywhere else. */
export const appPath = (url: unknown): string | null =>
  typeof url === "string" && url.length <= 300 && /^\/(?![\/\\])[^\s\\]*$/.test(url) ? url : null;
