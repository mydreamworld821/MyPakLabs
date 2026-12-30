import { describe, expect, it } from "vitest";
import { checkQuery, checkRpc, scopedCalls, type Call } from "../../supabase/functions/admin-data/policy";
import { remoteTable } from "@/lib/adminDb";
import { parseEmbeds } from "@/lib/firestoreDb";

const admin = { isAdmin: true, isModerator: false };
const moderator = { isAdmin: false, isModerator: true };
const patient = { isAdmin: false, isModerator: false };
const read: Call[] = [["select", ["*"]]];

describe("staff data gateway", () => {
  it("refuses people who are not staff", () => {
    expect(checkQuery(patient, "labs", read)).toBe("Staff only.");
    expect(checkRpc(patient, "add_nurse_earnings")).not.toBeNull();
  });
  it("lets an admin read and change the data the panel manages", () => {
    expect(checkQuery(admin, "labs", read)).toBeNull();
    expect(checkQuery(admin, "labs", [["update", [{ name: "x" }]], ["eq", ["id", "1"]]])).toBeNull();
    expect(checkRpc(admin, "add_nurse_earnings")).toBeNull();
    // The patient reward wallet is switched off, so nobody can change credits.
    expect(checkRpc(admin, "add_wallet_credits")).not.toBeNull();
    expect(checkQuery(admin, "wallets", read)).not.toBeNull();
  });
  it("never changes or deletes every record at once", () => {
    expect(checkQuery(admin, "labs", [["delete", []]])).toBe("Refusing to change every record.");
    expect(checkQuery(admin, "labs", [["update", [{ name: "x" }]]])).toBe("Refusing to change every record.");
  });
  it("keeps moderators to looking up directories", () => {
    expect(checkQuery(moderator, "doctors", [["select", ["id, full_name"]]])).toBeNull();
    expect(checkQuery(moderator, "wallets", read)).not.toBeNull();
    expect(checkQuery(moderator, "labs", [["update", [{ name: "x" }]], ["eq", ["id", "1"]]])).toBe("Only an admin can change this.");
    expect(checkQuery(moderator, "labs", [["select", ["name, wallets(*)"]]])).not.toBeNull();
    expect(checkRpc(moderator, "add_nurse_earnings")).toBeNull();
    expect(checkRpc(moderator, "add_wallet_credits")).not.toBeNull();
  });
  it("shows moderators only public records and the details their screens need", () => {
    const doctorLookup: Call[] = [
      ["select", ["id, full_name, phone, doctor_specializations:specialization_id ( name )"]],
      ["in", ["id", ["1"]]],
    ];
    expect(checkQuery(moderator, "doctors", doctorLookup)).toBeNull();
    // Applicants awaiting review and switched-off tests are filtered out by the server itself.
    expect(scopedCalls(moderator, "doctors", doctorLookup)[1]).toEqual(["eq", ["status", "approved"]]);
    expect(scopedCalls(moderator, "tests", [["select", ["id, name"]]])).toContainEqual(["eq", ["is_active", true]]);
    expect(checkQuery(moderator, "tests", [["select", ["id, name, category, sample_type"]], ["eq", ["is_active", true]], ["order", ["name"]]])).toBeNull();
    expect(scopedCalls(admin, "doctors", doctorLookup)).toEqual(doctorLookup);
    // Private details and ways around the filter are refused.
    expect(checkQuery(moderator, "doctors", read)).not.toBeNull();
    expect(checkQuery(moderator, "doctors", [["select", ["id, email"]]])).not.toBeNull();
    expect(checkQuery(moderator, "doctors", [["select", ["id, pmc_number"]]])).not.toBeNull();
    expect(checkQuery(moderator, "doctors", [["select", ["id"]], ["eq", ["email", "a@b.c"]]])).not.toBeNull();
    expect(checkQuery(moderator, "doctors", [["select", ["id"]], ["or", ["status.eq.pending"]]])).not.toBeNull();
    expect(checkQuery(moderator, "doctors", [["eq", ["id", "1"]], ["select", ["id"]]])).not.toBeNull();
    expect(checkQuery(moderator, "lab_tests", [["select", ["test_id, tests(name)"]]])).not.toBeNull();
    expect(checkQuery(moderator, "nurses", [["select", ["id, cnic_url"]]])).not.toBeNull();
  });
  it("does not serve data that lives in Firebase or is outside the panel", () => {
    expect(checkQuery(admin, "orders", read)).toBe("This data lives in Firebase.");
    expect(checkQuery(admin, "fcm_tokens", read)).not.toBeNull();
    expect(checkQuery(admin, "labs", [["select", ["*, chat_messages(*)"]]])).not.toBeNull();
    expect(checkQuery(admin, "labs", [["rpc", ["x"]]])).not.toBeNull();
  });
});

describe("admin data helper", () => {
  it("sends the query a screen builds to the server", async () => {
    let sent: any;
    const reply = { data: [{ id: "1" }], error: null, count: null };
    const result = await remoteTable("labs", async (body) => { sent = body; return reply; })
      .select("id, name").eq("is_active", true).order("name", { ascending: true });
    expect(result).toBe(reply);
    expect(sent).toEqual({
      table: "labs",
      calls: [["select", ["id, name"]], ["eq", ["is_active", true]], ["order", ["name", { ascending: true }]]],
    });
  });
  it("finds the provider details a booking list asks for", () => {
    expect(parseEmbeds("*, labs:lab_id ( name, discount_percentage )")).toEqual([
      { as: "labs", table: "labs", foreignKey: "lab_id", columns: "name, discount_percentage" },
    ]);
    expect(parseEmbeds("*, nurse:nurses(id, full_name)")).toEqual([
      { as: "nurse", table: "nurses", foreignKey: "nurse_id", columns: "id, full_name" },
    ]);
    expect(parseEmbeds("id, doctors:doctor_id (full_name, doctor_specializations:specialization_id (name))")[0].columns)
      .toBe("full_name, doctor_specializations:specialization_id (name)");
    expect(parseEmbeds("id, status")).toEqual([]);
  });
});
