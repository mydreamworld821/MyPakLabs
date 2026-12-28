import jsPDF from "jspdf";
import { amountDue, collectionMapLink, dayLabel, slotLabel } from "@/lib/labCollection";

interface CollectionOrder {
  unique_id: string;
  status: string;
  tests?: { test_name?: string; price?: number; discounted_price?: number }[];
  original_total?: number;
  discounted_total?: number;
  home_collection_charge?: number;
  collection_type?: string;
  collection_date?: string;
  collection_time?: string;
  collection_slot_minutes?: number;
  patient_name?: string | null;
  patient_phone?: string | null;
  patient_age?: number | null;
  patient_gender?: string | null;
  patient_address?: string | null;
  patient_lat?: number | null;
  patient_lng?: number | null;
  created_at: string;
}

const money = (value: unknown) => `PKR ${Math.round(Number(value) || 0).toLocaleString("en-PK")}`;

/** The slip a lab's team takes along for a confirmed home sample collection. */
export const generateCollectionPDF = (order: CollectionOrder, labName: string) => {
  const doc = new jsPDF();
  const width = doc.internal.pageSize.getWidth();
  const margin = 15;
  let y = 18;

  doc.setFillColor(0, 180, 216);
  doc.rect(0, 0, width, 28, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("Home Sample Collection", margin, 13);
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text(`${labName} · MyPakLabs`, margin, 21);
  doc.setFont("helvetica", "bold");
  doc.text(order.unique_id, width - margin, 13, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.text(order.status.toUpperCase(), width - margin, 21, { align: "right" });

  y = 40;
  doc.setTextColor(20, 30, 40);
  const section = (title: string) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text(title, margin, y);
    y += 2;
    doc.setDrawColor(200, 210, 220);
    doc.line(margin, y, width - margin, y);
    y += 6;
  };
  const line = (label: string, value: string) => {
    if (!value) return;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text(label, margin, y);
    doc.setFont("helvetica", "normal");
    const wrapped = doc.splitTextToSize(value, width - margin * 2 - 45);
    doc.text(wrapped, margin + 45, y);
    y += wrapped.length * 5 + 1.5;
  };

  section("Collection");
  line("Date", dayLabel(order.collection_date));
  line("Time", order.collection_time ? slotLabel(order.collection_time, order.collection_slot_minutes) : "");
  y += 3;

  section("Patient");
  line("Name", order.patient_name ?? "");
  line("Age / Gender", [order.patient_age != null ? `${order.patient_age} years` : "", order.patient_gender ?? ""].filter(Boolean).join(" / "));
  line("Phone", order.patient_phone ?? "");
  line("Address", order.patient_address ?? "");
  const map = collectionMapLink(order);
  if (map) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text("Google Maps", margin, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(0, 110, 180);
    doc.textWithLink("Open the patient's location", margin + 45, y, { url: map });
    doc.setTextColor(20, 30, 40);
    y += 6.5;
  }
  y += 3;

  section("Tests");
  doc.setFontSize(10);
  for (const test of order.tests ?? []) {
    if (y > 265) {
      doc.addPage();
      y = 20;
    }
    doc.setFont("helvetica", "normal");
    const name = doc.splitTextToSize(String(test.test_name ?? "Test").replace(/[^\x20-\x7E]/g, "").trim(), width - margin * 2 - 40);
    doc.text(name, margin, y);
    doc.text(money(test.discounted_price ?? test.price), width - margin, y, { align: "right" });
    y += name.length * 5 + 1;
  }
  y += 3;
  doc.line(margin, y, width - margin, y);
  y += 6;
  const total = (label: string, value: string, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(bold ? 12 : 10);
    doc.text(label, margin, y);
    doc.text(value, width - margin, y, { align: "right" });
    y += bold ? 8 : 6;
  };
  total("Tests after discount", money(order.discounted_total));
  total("Home collection charge", Number(order.home_collection_charge) > 0 ? money(order.home_collection_charge) : "Free");
  total("Amount to collect", money(amountDue(order)), true);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(110, 120, 130);
  doc.text(`Booked ${new Date(order.created_at).toLocaleString("en-PK", { timeZone: "Asia/Karachi" })} (Pakistan time) · www.mypaklabs.com`, margin, 287);

  doc.save(`home-collection-${order.unique_id}.pdf`);
};
