import { describe, expect, it } from "vitest";
import { memberAlert } from "../../supabase/functions/send-fcm-notification/content";
import { bookingAlert, bookingRecipients, bookingUrl, whenText } from "../../supabase/functions/push-notify/content";
import { isStaleToken } from "../../supabase/functions/_shared/pushTokens";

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

describe("booking push alerts", () => {
  it("tells the nurse about a new multi-visit request and opens her dashboard", () => {
    const alert = bookingAlert({
      table: "nurse_bookings", event: "created", recipient: "provider", id: "b1",
      date: "2026-12-28", time: "10:00 AM", count: 3,
    });
    expect(alert.title).toBe("New nurse visit request (3 visits)");
    expect(alert.body).toContain("3 nurse visits, the first on 2026-12-28 at 10:00 AM");
    expect(alert.data).toMatchObject({ type: "appointment", url: "/nurse-dashboard", entityId: "b1" });
  });

  it("tells the patient when a booking is confirmed, cancelled or completed", () => {
    for (const status of ["confirmed", "cancelled", "completed"]) {
      const alert = bookingAlert({
        table: "appointments", event: "updated", recipient: "patient", id: "a1", status,
        date: "2026-12-28", time: "14:30",
      });
      expect(alert.title).toBe(`Doctor appointment ${status}`);
      expect(alert.body).toBe(`Your doctor appointment on 2026-12-28 at 14:30 was ${status}. Open My Bookings for details.`);
      expect(alert.data.url).toBe("/my-bookings");
    }
  });

  it("never repeats text typed into a booking", () => {
    const alert = bookingAlert({
      table: "orders", event: "updated", recipient: "patient", id: "o1",
      status: "Pay at evil.example", date: "tomorrow <b>", time: "call 0300",
    });
    expect(alert.title).toBe("Lab test booking update");
    expect(alert.body).toBe("Your lab test booking was updated. Open My Bookings for details.");
    expect(whenText("2026-12-28T09:00:00Z", "9:05 pm")).toBe(" on 2026-12-28 at 9:05 pm");
  });

  it("sends each kind of recipient to their own screen", () => {
    expect(bookingUrl("medicine_orders", "provider")).toBe("/pharmacy-dashboard");
    expect(bookingUrl("nurse_bookings", "admin")).toBe("/admin/nurse-bookings");
    expect(bookingUrl("appointments", "moderator")).toBe("/moderator/doctor-appointments");
  });

  it("alerts everyone on the booking except the person who made the change", () => {
    const staff = [{ user_id: "admin-1", role: "admin" }, { user_id: "mod-1", role: "moderator" }];
    const created = bookingRecipients({ callerUid: "patient-1", patientUid: "patient-1", providerUid: "nurse-1", staff });
    expect([...created]).toEqual([["nurse-1", "provider"], ["admin-1", "admin"], ["mod-1", "moderator"]]);

    const accepted = bookingRecipients({ callerUid: "nurse-1", patientUid: "patient-1", providerUid: "nurse-1" });
    expect([...accepted]).toEqual([["patient-1", "patient"]]);

    // An admin who is also the nurse gets one alert, as the nurse.
    const both = bookingRecipients({ callerUid: "patient-1", patientUid: "patient-1", providerUid: "admin-1", staff });
    expect(both.get("admin-1")).toBe("provider");
  });

  it("forgets only devices the messaging service says are gone", () => {
    expect(isStaleToken(404, "UNREGISTERED")).toBe(true);
    expect(isStaleToken(400, "The registration token is not a valid FCM registration token")).toBe(true);
    expect(isStaleToken(400, "Invalid JSON payload received")).toBe(false);
    expect(isStaleToken(429, "QUOTA_EXCEEDED")).toBe(false);
  });
});
