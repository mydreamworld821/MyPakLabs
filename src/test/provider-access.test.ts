import { beforeEach, describe, expect, it, vi } from "vitest";

const setDoc = vi.fn(async (..._args: unknown[]) => undefined);
const deleteDoc = vi.fn(async (..._args: unknown[]) => undefined);
vi.mock("@/lib/firebase", () => ({ db: {} }));
vi.mock("firebase/firestore", () => ({
  doc: (_db: unknown, table: string, id: string) => `${table}/${id}`,
  setDoc: (...args: unknown[]) => setDoc(...args),
  deleteDoc: (...args: unknown[]) => deleteDoc(...args),
}));

import { syncProviderAccount } from "@/lib/providerAccess";

describe("booking access for doctors and pharmacies", () => {
  beforeEach(() => { setDoc.mockClear(); deleteDoc.mockClear(); });

  it("gives an approved doctor's account access to that doctor's bookings", async () => {
    await syncProviderAccount("doctor", "doc-1", "user-1", true);
    expect(setDoc).toHaveBeenCalledWith("provider_accounts/doc-1", expect.objectContaining({ kind: "doctor", user_id: "user-1" }));
    expect(deleteDoc).not.toHaveBeenCalled();
  });

  it("takes access away when a pharmacy is no longer approved", async () => {
    await syncProviderAccount("pharmacy", "store-1", "user-1", false);
    expect(deleteDoc).toHaveBeenCalledWith("provider_accounts/store-1");
    expect(setDoc).not.toHaveBeenCalled();
  });

  it("never grants access without an account", async () => {
    await syncProviderAccount("doctor", "doc-1", null, true);
    expect(setDoc).not.toHaveBeenCalled();
  });
});
