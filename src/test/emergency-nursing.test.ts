import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/firebase", () => ({ db: {}, auth: {} }));
vi.mock("@/lib/emergencyPush", () => ({ notifyEmergency: vi.fn() }));

import { newestFirst, offerId, priceFrom } from "@/lib/emergencyStore";
import { emergencyAlert, emergencyAudience } from "../../supabase/functions/push-notify/emergency";

const who = (event: any, callerUid: string, status: string, acceptedNurseUid: string | null = null) =>
  emergencyAudience({ event, callerUid, patientUid: "patient", acceptedNurseUid, status });

describe("emergency nursing offers", () => {
  it("keeps one offer per nurse on a request", () => {
    expect(offerId("req-1", "nurse-1")).toBe("req-1_nurse-1");
  });

  it("accepts only whole prices from 1 to 1,000,000", () => {
    expect(priceFrom("2500")).toBe(2500);
    expect(priceFrom(1_000_000)).toBe(1_000_000);
    expect(priceFrom("0")).toBeNull();
    expect(priceFrom("-5")).toBeNull();
    expect(priceFrom("1000001")).toBeNull();
    expect(priceFrom("")).toBeNull();
    expect(priceFrom("abc")).toBeNull();
  });

  it("lists the newest first", () => {
    const rows = [{ id: "a", created_at: "2026-12-27T09:00:00Z" }, { id: "b", created_at: "2026-12-27T10:00:00Z" }];
    expect(newestFirst(rows).map((r) => r.id)).toEqual(["b", "a"]);
  });
});

describe("who hears about an emergency request", () => {
  it("alerts nurses only when the patient posts a live request", () => {
    expect(who("created", "patient", "live")).toBe("nurses");
    expect(who("created", "someone-else", "live")).toBeNull();
    expect(who("created", "patient", "cancelled")).toBeNull();
  });

  it("tells the patient about a nurse's offer, and the nurse about a counter offer", () => {
    expect(who("offer", "nurse", "live")).toBe("patient");
    expect(who("offer", "patient", "live")).toBeNull();
    expect(who("counter", "patient", "live")).toBe("nurse");
    expect(who("counter", "nurse", "live")).toBeNull();
  });

  it("tells the chosen nurse when the patient accepts or cancels, and the patient when the nurse moves on", () => {
    expect(who("accepted", "patient", "accepted", "nurse")).toBe("nurse");
    expect(who("accepted", "nurse", "accepted", "nurse")).toBeNull();
    expect(who("status", "nurse", "in_progress", "nurse")).toBe("patient");
    expect(who("status", "patient", "cancelled", "nurse")).toBe("nurse");
    expect(who("status", "patient", "cancelled", null)).toBeNull();
    expect(who("status", "stranger", "in_progress", "nurse")).toBeNull();
  });

  it("opens the right screen for each side", () => {
    expect(emergencyAlert({ event: "created", audience: "nurses", id: "r1", urgency: "critical" }).data)
      .toMatchObject({ type: "emergency", url: "/nurse-emergency-feed", requestId: "r1", urgency: "critical" });
    expect(emergencyAlert({ event: "offer", audience: "patient", id: "r1" }).data.url).toBe("/emergency-request/r1");
    expect(emergencyAlert({ event: "accepted", audience: "nurse", id: "r1" }).data.url).toBe("/nurse-active-job/r1");
    expect(emergencyAlert({ event: "counter", audience: "nurse", id: "r1" }).data.url).toBe("/nurse-emergency-feed");
  });
});
