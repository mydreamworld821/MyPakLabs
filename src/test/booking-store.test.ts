import { formatSequence, slotKey } from "@/lib/bookingStore";
import { withDefaults } from "@/lib/firestoreDb";

vi.mock("@/lib/firebase", () => ({ db: {}, auth: {}, storage: {} }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

it("locks one time per provider, day and time", () => {
  expect(slotKey("doc-1", "2026-12-25", "05:15 PM")).toBe("doc-1_2026-12-25_05:15 PM");
  expect(slotKey("doc-1", "2026-12-25", "05:15 PM")).not.toBe(slotKey("doc-1", "2026-12-25", "05:35 PM"));
  expect(slotKey("doc-1", "2026-12-25", "05:15 PM")).not.toBe(slotKey("doc-2", "2026-12-25", "05:15 PM"));
});

it("shows booking numbers with five digits", () => {
  expect(formatSequence("MPL-2026-12", 1)).toBe("MPL-2026-12-00001");
  expect(formatSequence("MPL-24-DR", 42)).toBe("MPL-24-DR-00042");
});

it("starts every new booking as pending", () => {
  for (const table of ["orders", "appointments", "nurse_bookings", "medicine_orders"]) {
    expect(withDefaults(table, {}).status).toBe("pending");
  }
  expect(withDefaults("prescriptions", {}).status).toBe("pending_review");
  expect(withDefaults("orders", { status: "pending", unique_id: "X" }).is_availed).toBe(false);
});
