import { describe, expect, it } from "vitest";
import { discountedPrice, discountPercent, isBillable, labReport } from "../../supabase/functions/lab-partner/pricing";
import { mouClauses } from "@/lib/labMou";

describe("lab test prices", () => {
  it("works out the discounted price from the price and the discount percentage", () => {
    expect(discountedPrice(1000, 20)).toBe(800);
    expect(discountedPrice(1250, 15)).toBe(1063);
    expect(discountedPrice(500, 0)).toBe(500);
    expect(discountedPrice(500, 150)).toBe(0);
  });

  it("reads the discount percentage back from saved prices", () => {
    expect(discountPercent(1000, 800)).toBe(20);
    expect(discountPercent(1000, null)).toBe(0);
    expect(discountPercent(1000, 1200)).toBe(0);
  });
});

describe("lab report and share distribution", () => {
  const orders = [
    { user_id: "a", status: "completed", is_availed: false, original_total: 2000, discounted_total: 1600 },
    { user_id: "a", status: "confirmed", is_availed: true, original_total: 1000, discounted_total: 800 },
    { user_id: "b", status: "pending", is_availed: false, original_total: 500, discounted_total: 400 },
    { user_id: "c", status: "cancelled", is_availed: true, original_total: 900, discounted_total: 700 },
  ];

  it("counts a booking for the share only when completed or availed, never when cancelled", () => {
    expect(orders.map(isBillable)).toEqual([true, true, false, false]);
  });

  it("splits what patients paid by the MOU percentage", () => {
    const report = labReport(orders, 10);
    expect(report).toMatchObject({
      bookings: 4, patients: 3, pending: 1, confirmed: 1, completed: 1, cancelled: 1, discountAvailed: 1, billable: 2,
      originalTotal: 3000, discountGiven: 600, collected: 2400, platformShare: 240, labShare: 2160,
    });
  });
});

describe("MOU", () => {
  it("states the agreed percentages", () => {
    const text = mouClauses({ labName: "City Lab", representative: "Ali", patientDiscount: 20, platformShare: 10 })
      .map((clause) => clause.text).join(" ");
    expect(text).toContain("City Lab");
    expect(text).toContain("discount of 20%");
    expect(text).toContain("pays the Platform 10%");
  });
});

describe("bulk test upload", async () => {
  const { mergeTest, sheetRows } = await import("../../supabase/functions/lab-partner/bulkTests");

  it("needs only the test name and removes repeated names", () => {
    const rows = sheetRows([
      { "test_name *": "CBC", original_price: 500, "discount_%": 20 },
      { "test_name *": "Thyroid Panel", original_price: "1,200", "discount_%": "" },
      { "test_name *": "Lipid Profile", original_price: "", "discount_%": "" },
      { "test_name *": "cbc", original_price: 600, "discount_%": 10 },
      { "test_name *": "", original_price: 90, "discount_%": "" },
    ]);
    expect(rows).toEqual([
      { name: "cbc", price: 600, discount: 10 },
      { name: "Thyroid Panel", price: 1200, discount: null },
      { name: "Lipid Profile", price: null, discount: null },
    ]);
  });

  it("works out the discounted price automatically", () => {
    expect(mergeTest(null, { name: "CBC", price: 500, discount: 20 })).toEqual({ price: 500, discounted_price: 400, is_available: true });
    expect(mergeTest(null, { name: "Thyroid Panel", price: 1200, discount: null })).toEqual({ price: 1200, discounted_price: null, is_available: true });
  });

  it("saves a new test without a price hidden until the price is added", () => {
    expect(mergeTest(null, { name: "Lipid Profile", price: null, discount: null })).toEqual({ price: 0, discounted_price: null, is_available: false });
  });

  it("merges with an existing test: empty cells keep what the lab already has", () => {
    const existing = { price: 1000, discounted_price: 800, is_available: true };
    expect(mergeTest(existing, { name: "CBC", price: null, discount: null })).toEqual(existing);
    expect(mergeTest(existing, { name: "CBC", price: 2000, discount: null })).toEqual({ price: 2000, discounted_price: 1600, is_available: true });
    expect(mergeTest(existing, { name: "CBC", price: null, discount: 50 })).toEqual({ price: 1000, discounted_price: 500, is_available: true });
    expect(mergeTest({ price: 0, discounted_price: null, is_available: false }, { name: "CBC", price: 700, discount: null }))
      .toEqual({ price: 700, discounted_price: null, is_available: true });
  });
});

describe("lab booking emails", async () => {
  const { orderEmailPlan } = await import("../../supabase/functions/push-notify/orderRules");

  it("sends a new booking to the lab and to the patient who made it", () => {
    expect(orderEmailPlan({ event: "created", status: "pending", callerUid: "p1", patientUid: "p1" })).toEqual(["lab-order-lab", "lab-order-request"]);
    expect(orderEmailPlan({ event: "created", status: "pending", callerUid: "x", patientUid: "p1" })).toEqual([]);
  });

  it("sends the confirmation to the patient only, and nothing for other changes", () => {
    expect(orderEmailPlan({ event: "updated", status: "confirmed", callerUid: "lab", patientUid: "p1" })).toEqual(["lab-order-confirmed"]);
    expect(orderEmailPlan({ event: "updated", status: "completed", callerUid: "lab", patientUid: "p1" })).toEqual([]);
    expect(orderEmailPlan({ event: "updated", status: "cancelled", callerUid: "lab", patientUid: "p1" })).toEqual([]);
  });
});
