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
