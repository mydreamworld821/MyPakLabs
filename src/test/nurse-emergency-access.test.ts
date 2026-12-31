import { describe, expect, it } from "vitest";
import { accessChanges, takesEmergencies } from "../../supabase/functions/_shared/nurseAccessRule";

describe("who takes emergency requests", () => {
  it("is every approved nurse the admin left Live, with no other activation", () => {
    expect(takesEmergencies({ status: "approved", is_active: true })).toBe(true);
    expect(takesEmergencies({ status: "approved", is_active: null })).toBe(true);
  });

  it("stops when the admin switches the nurse Offline or the nurse is not approved", () => {
    expect(takesEmergencies({ status: "approved", is_active: false })).toBe(false);
    expect(takesEmergencies({ status: "pending", is_active: true })).toBe(false);
    expect(takesEmergencies({ status: "suspended", is_active: true })).toBe(false);
    expect(takesEmergencies(null)).toBe(false);
  });

  it("gives access to Live nurses that lack it and removes it from everyone else", () => {
    const nurses = [
      { id: "n1", firebase_uid: "u1", status: "approved", is_active: true },
      { id: "n2", firebase_uid: "u2", status: "approved", is_active: true },
      { id: "n3", firebase_uid: "u3", status: "approved", is_active: false },
      { id: "n4", firebase_uid: null, status: "approved", is_active: true },
    ];
    const changes = accessChanges(nurses, ["u2", "u3", "gone"]);
    expect(changes.grant.map((nurse) => nurse.id)).toEqual(["n1"]);
    expect(changes.remove).toEqual(["u3", "gone"]);
  });
});
