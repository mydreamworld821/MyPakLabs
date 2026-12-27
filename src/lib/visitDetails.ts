// What a patient adds to a home nurse visit: several services, a GPS position and a prescription.

export const MAX_VISIT_SERVICES = 20;
export const MAX_PRESCRIPTION_BYTES = 2 * 1024 * 1024;

/** The text every booking screen shows for the chosen services. */
export const serviceLabel = (services: string[]) => services.join(", ");

/** The services of a booking as a list; older bookings saved a single service. */
export const bookedServices = (booking: { services_needed?: unknown; service_needed?: string | null }): string[] =>
  Array.isArray(booking.services_needed) && booking.services_needed.length
    ? booking.services_needed.map(String)
    : booking.service_needed ? [booking.service_needed] : [];

/** Why a prescription file cannot be attached, or null when it can: a picture or PDF of up to 2 MB. */
export const prescriptionProblem = (file: { size: number; type: string }): string | null => {
  if (!file.type.startsWith("image/") && file.type !== "application/pdf") return "Please choose a picture or a PDF file.";
  if (file.size > MAX_PRESCRIPTION_BYTES) return "The prescription must be 2 MB or smaller.";
  return null;
};

/** Where a visit's prescription is stored: only the patient, the booked nurse and staff can open it. */
export const prescriptionPath = (patientUid: string, nurseUid: string | null, fileName: string) => {
  const extension = (fileName.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8) || "bin";
  return `nurse-visit-prescriptions/${patientUid}/${nurseUid || "none"}/${Date.now()}.${extension}`;
};

/** Google Maps directions to the patient: the saved GPS position when there is one, else the typed address. */
export const mapsLink = (booking: { patient_lat?: unknown; patient_lng?: unknown; patient_address?: string | null }): string | null => {
  const { patient_lat: lat, patient_lng: lng } = booking;
  if (typeof lat === "number" && typeof lng === "number") {
    return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  }
  return booking.patient_address
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(booking.patient_address)}`
    : null;
};
