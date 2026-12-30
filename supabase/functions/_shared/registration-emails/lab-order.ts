// Lab test booking emails: the request to the lab partner, the "sent to the lab" notice to the
// patient, and the confirmation to the patient with the lab's details and addresses.
import { confirmBlock, slipBlock } from "./booking.ts";
import { badge, e, layout, paragraph, row, SITE, subjectText, table, type Payload, type Rendered } from "./layout.ts";

const money = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? `PKR ${Math.round(value).toLocaleString("en-US")}` : "");
const percent = (value: unknown) => (typeof value === "number" && value > 0 ? `${value}%` : "");

const bookingRows = (p: Payload): string[] => [
  row("Booking ID", p.unique_id), row("Lab", p.lab_name), row("Tests", p.tests),
  row("Total price", money(p.original_total)), row("Discount", percent(p.discount_percentage)),
  row("Sample collection", p.collection),
  ...(p.home_collection ? [
    row("Collection date and time", p.collection_when), row("Collection address", p.patient_address),
    row("Tests after discount", money(p.discounted_total)),
    row("Home collection charge", p.home_charge === 0 ? "Free" : money(p.home_charge)),
  ] : []),
  row("Amount to pay", money(p.amount_due ?? p.discounted_total)), row("Valid until", p.validity_date),
];

const labRows = (p: Payload): string[] => [
  row("Lab", p.lab_name), row("Phone", p.lab_phone), row("Email", p.lab_email), row("Timings", p.lab_timing),
  ...(Array.isArray(p.branches) ? p.branches : [])
    .filter((item): item is { name: unknown; line: unknown } => !!item && typeof item === "object")
    .map((item) => row(String(item.name || "Branch"), item.line)),
];

/** To the lab partner: a patient asked for these tests; please confirm. */
export const labOrderLab = (p: Payload): Rendered => {
  const id = subjectText(p.unique_id, "booking");
  return {
    subject: `New lab booking ${id} – please confirm`,
    html: layout({
      title: "New booking request",
      preview: `A patient booked tests at ${subjectText(p.lab_name, "your lab")}. Please confirm it in your Lab Dashboard.`,
      body: [
        paragraph(badge("WAITING FOR YOUR CONFIRMATION")),
        paragraph("A patient has booked tests at your lab through MyPakLabs. Press <strong>Confirm booking</strong> below to accept it, or answer it in your Lab Dashboard."),
        table([row("Patient", p.patient_name), row("Patient phone", p.patient_phone),
          row("Age and gender", p.patient_details), row("Location on Google Maps", p.map_link), ...bookingRows(p)]),
        confirmBlock(p),
        paragraph(`<a href="${SITE}/lab-dashboard" style="color:#00b4d8;font-weight:700;text-decoration:none;">Open Lab Dashboard</a>`),
      ].join(""),
    }),
  };
};

/** To the patient: the request went to the lab and is waiting for its confirmation. */
export const labOrderRequest = (p: Payload): Rendered => {
  const id = subjectText(p.unique_id, "booking");
  return {
    subject: `Your lab booking ${id} was sent to the lab – MyPakLabs`,
    html: layout({
      title: "Booking request sent",
      preview: `Your booking at ${subjectText(p.lab_name, "the lab")} is waiting for the lab's confirmation.`,
      body: [
        paragraph(`Dear ${e(p.patient_name || "Patient")},`),
        paragraph(badge("WAITING FOR LAB CONFIRMATION")),
        paragraph("We have sent your lab test booking to the lab. You will get another email with the lab's address as soon as the lab confirms it."),
        table(bookingRows(p)),
        slipBlock(p),
      ].join(""),
    }),
  };
};

/** To the patient only: the lab confirmed; here are the lab's details and addresses. */
export const labOrderConfirmed = (p: Payload): Rendered => {
  const id = subjectText(p.unique_id, "booking");
  return {
    subject: `Confirmed: your lab booking ${id} – MyPakLabs`,
    html: layout({
      title: "Your lab booking is confirmed",
      preview: `${subjectText(p.lab_name, "The lab")} confirmed your booking. Lab address and contact details inside.`,
      body: [
        paragraph(`Dear ${e(p.patient_name || "Patient")},`),
        paragraph(badge("CONFIRMED", "#166534", "#dcfce7")),
        paragraph(p.home_collection
          ? "The lab has <strong>confirmed</strong> your home sample collection. The lab's team will come to your address at the date and time below. Please keep your phone on."
          : "The lab has <strong>confirmed</strong> your booking. Visit any branch below and show your Booking ID to get your discount."),
        table(bookingRows(p)),
        `<h2 style="margin:20px 0 0;color:#0b3b5a;font-size:16px;">Lab details and address</h2>`,
        table(labRows(p)),
        slipBlock(p),
      ].join(""),
    }),
  };
};
