// Doctor appointment, nurse visit and medicine order emails: the request to the provider with a
// Confirm button, the slip to the patient, and the confirmation to the patient.
import { badge, button, e, layout, paragraph, row, SITE, subjectText, table, type Payload, type Rendered } from "./layout.ts";

const rows = (p: Payload): string[] =>
  (Array.isArray(p.rows) ? p.rows : [])
    .filter((item): item is unknown[] => Array.isArray(item) && item.length === 2)
    .map((item) => row(String(item[0]), item[1]));

const linkLine = (label: string, href: unknown): string =>
  typeof href === "string" && href.startsWith("https://")
    ? paragraph(`<a href="${e(href)}" style="color:#00b4d8;font-weight:700;text-decoration:none;">${e(label)}</a>`) : "";
const kind = (p: Payload) => subjectText(p.kind, "Booking");

/** A Confirm button that confirms the booking when opened, with the slip link under it. */
export const confirmBlock = (p: Payload): string =>
  typeof p.confirm_link === "string" && p.confirm_link.startsWith("https://")
    ? [
      button("Confirm booking", p.confirm_link),
      paragraph(`<span style="font-size:13px;color:#5b7083;">Pressing the button confirms this booking straight away and tells the patient. The button works for 14 days.</span>`),
      linkLine("View or download the booking slip (PDF)", p.slip_link),
    ].join("")
    : linkLine("View or download the booking slip (PDF)", p.slip_link);

/** The slip button every patient email carries. */
export const slipBlock = (p: Payload): string =>
  typeof p.slip_link === "string" && p.slip_link.startsWith("https://")
    ? button("View booking slip (PDF)", p.slip_link) : button("View My Bookings", `${SITE}/my-bookings`);

/** To the provider: a patient booked; confirm with one click. */
export const bookingProvider = (p: Payload): Rendered => {
  const id = subjectText(p.unique_id, "booking");
  return {
    subject: `New ${kind(p).toLowerCase()} ${id} – please confirm`,
    html: layout({
      title: `New ${kind(p).toLowerCase()} request`,
      preview: `${subjectText(p.patient_name, "A patient")} booked with you on MyPakLabs. Confirm it with one click.`,
      body: [
        paragraph(badge("WAITING FOR YOUR CONFIRMATION")),
        paragraph("A patient has booked with you through MyPakLabs. Press <strong>Confirm booking</strong> below to accept it. You can also answer it in your dashboard."),
        table(rows(p)),
        confirmBlock(p),
      ].join(""),
    }),
  };
};

/** To the patient: the booking was sent and is waiting; here is the slip. */
export const bookingRequest = (p: Payload): Rendered => {
  const id = subjectText(p.unique_id, "booking");
  return {
    subject: `Your ${kind(p).toLowerCase()} ${id} – booking slip – MyPakLabs`,
    html: layout({
      title: "Booking request sent",
      preview: `Your ${kind(p).toLowerCase()} is waiting for confirmation. Your booking slip is inside.`,
      body: [
        paragraph(`Dear ${e(p.patient_name || "Patient")},`),
        paragraph(badge("WAITING FOR CONFIRMATION")),
        paragraph(`We have sent your booking to ${e(p.provider_name || "the provider")}. You will get another email as soon as it is confirmed. Your booking slip is at the link below.`),
        table(rows(p)),
        slipBlock(p),
      ].join(""),
    }),
  };
};

/** To the patient: the provider confirmed. */
export const bookingConfirmed = (p: Payload): Rendered => {
  const id = subjectText(p.unique_id, "booking");
  return {
    subject: `Confirmed: your ${kind(p).toLowerCase()} ${id} – MyPakLabs`,
    html: layout({
      title: `Your ${kind(p).toLowerCase()} is confirmed`,
      preview: `${subjectText(p.provider_name, "The provider")} confirmed your booking. Your booking slip is inside.`,
      body: [
        paragraph(`Dear ${e(p.patient_name || "Patient")},`),
        paragraph(badge("CONFIRMED", "#166534", "#dcfce7")),
        paragraph(`${e(p.provider_name || "The provider")} has <strong>confirmed</strong> your booking. Please keep your phone on and show your Booking ID when asked.`),
        table(rows(p)),
        slipBlock(p),
      ].join(""),
    }),
  };
};
