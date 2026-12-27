import { describe, expect, it } from "vitest";
import { bookedServices, mapsLink, prescriptionProblem, serviceLabel } from "@/lib/visitDetails";

describe("nurse visit details", () => {
  it("accepts a prescription picture or PDF of up to 2 MB only", () => {
    const twoMb = 2 * 1024 * 1024;
    expect(prescriptionProblem({ size: twoMb, type: "application/pdf" })).toBeNull();
    expect(prescriptionProblem({ size: 500_000, type: "image/jpeg" })).toBeNull();
    expect(prescriptionProblem({ size: twoMb + 1, type: "image/png" })).toMatch(/2 MB/);
    expect(prescriptionProblem({ size: 1000, type: "video/mp4" })).toMatch(/picture or a PDF/);
  });

  it("keeps several chosen services, and still reads older single-service bookings", () => {
    expect(serviceLabel(["Injection", "Wound Dressing"])).toBe("Injection, Wound Dressing");
    expect(bookedServices({ services_needed: ["Injection", "Wound Dressing"], service_needed: "x" }))
      .toEqual(["Injection", "Wound Dressing"]);
    expect(bookedServices({ service_needed: "Injection" })).toEqual(["Injection"]);
  });

  it("opens the GPS position when saved, otherwise the typed address", () => {
    expect(mapsLink({ patient_lat: 33.6, patient_lng: 73.05, patient_address: "House 1" }))
      .toBe("https://www.google.com/maps/dir/?api=1&destination=33.6,73.05");
    expect(mapsLink({ patient_address: "House 1, Islamabad" })).toContain("query=House%201%2C%20Islamabad");
    expect(mapsLink({})).toBeNull();
  });
});
