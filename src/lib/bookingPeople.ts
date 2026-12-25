type Booking = Record<string, any>;

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);
const fromNotes = (notes: unknown, label: string) =>
  text(typeof notes === "string" ? notes.match(new RegExp(`${label}\\s*:\\s*([^|\\n]+)`, "i"))?.[1] : null);

/**
 * Who a doctor appointment is for, as the doctor sees it: the patient named on the booking,
 * and the account holder who made it when that is someone else.
 * Bookings made in the mobile app keep the name and phone inside the notes.
 */
export const bookingPatient = (booking: Booking) => {
  const bookedBy = text(booking.booked_by_name);
  const name = text(booking.patient_name) ?? fromNotes(booking.notes, "Patient") ?? bookedBy;
  const phone = text(booking.patient_phone) ?? fromNotes(booking.notes, "Phone");
  return {
    name,
    phone,
    bookedBy: bookedBy && name && bookedBy.toLowerCase() !== name.toLowerCase() ? bookedBy : null,
  };
};
