import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/invokeFunction", () => ({ invokeFunction: vi.fn() }));
import { isNewAccount } from "@/lib/registrationEmail";

describe("first-time account detection", () => {
  const now = new Date("2026-12-27T12:00:00Z").getTime();
  it("announces an account created just now", () => {
    expect(isNewAccount("Sun, 27 Dec 2026 11:59:00 GMT", now)).toBe(true);
  });
  it("does not announce an account that already existed", () => {
    expect(isNewAccount("Mon, 01 Jun 2026 10:00:00 GMT", now)).toBe(false);
  });
  it("does not announce when the creation time is missing", () => {
    expect(isNewAccount(undefined, now)).toBe(false);
  });
});
