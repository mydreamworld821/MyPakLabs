import { describe, expect, it } from "vitest";
import { memberAlert } from "../../supabase/functions/send-fcm-notification/content";

describe("push alerts from people who are not staff", () => {
  it("never carries the sender's own wording or link", () => {
    const alert = memberAlert({
      type: "chat", roomId: "room-1", messageType: "text",
      title: "Your account is blocked", body: "Pay at evil.example", url: "https://evil.example",
    });
    expect(alert?.title).toBe("New message on MyPakLabs");
    expect(alert?.body).toBe("You have a new message.");
    expect(alert?.data.url).toBe("/chat/room-1");
    expect(JSON.stringify(alert)).not.toContain("evil");
    expect(alert?.data.title).toBeUndefined();
  });
  it("keeps the emergency alert pointing at the nurse feed", () => {
    const alert = memberAlert({ type: "emergency_request", requestId: "abc", urgency: "critical", url: "/admin" });
    expect(alert?.title).toBe("🚨 CRITICAL - New Emergency Request");
    expect(alert?.data).toMatchObject({ requestId: "abc", url: "/nurse-emergency-feed" });
  });
  it("refuses a kind of alert it does not know", () => {
    expect(memberAlert({ type: "system" })).toBeNull();
    expect(memberAlert({ type: "chat", roomId: "../../x y" })).toBeNull();
    expect(memberAlert(undefined)).toBeNull();
  });
});
