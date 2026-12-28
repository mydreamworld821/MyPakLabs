// Pages a promotional email's button can open. Links to www.mypaklabs.com open inside the
// MyPakLabs app when it is installed (Android App Links) and in the browser otherwise.
export type Destination = { name: string; url: string; pick?: "lab" | "doctor" | "nurse" | "pharmacy" | "order" };

export const DESTINATION_GROUPS: { title: string; items: Destination[] }[] = [
  { title: "General Pages", items: [
    { name: "Home", url: "/" },
    { name: "All Services", url: "/" },
    { name: "About MyPakLabs", url: "/help" },
    { name: "Contact Us", url: "/help" },
    { name: "Offers and Discounts", url: "/health-packages" },
    { name: "Download the App", url: "/download" },
  ] },
  { title: "Laboratory Pages", items: [
    { name: "All Laboratories", url: "/labs" },
    { name: "Specific Laboratory", url: "", pick: "lab" },
    { name: "Laboratory Test Catalogue", url: "/compare" },
    { name: "Laboratory Booking", url: "/labs" },
  ] },
  { title: "Doctor Pages", items: [
    { name: "All Doctors", url: "/find-doctors" },
    { name: "Specific Doctor Profile", url: "", pick: "doctor" },
    { name: "Doctor Appointment Booking", url: "/find-doctors" },
    { name: "Video Consultation", url: "/video-consultation" },
    { name: "In-Clinic Consultation", url: "/in-clinic-visit" },
  ] },
  { title: "Nurse Pages", items: [
    { name: "All Nurses", url: "/find-nurses" },
    { name: "Specific Nurse Profile", url: "", pick: "nurse" },
    { name: "Nurse Booking", url: "/find-nurses" },
    { name: "Home Nursing Services", url: "/find-nurses" },
    { name: "Emergency Nursing", url: "/emergency-nursing-request" },
  ] },
  { title: "Pharmacy Pages", items: [
    { name: "All Pharmacies", url: "/pharmacies" },
    { name: "Specific Pharmacy", url: "", pick: "pharmacy" },
    { name: "Upload Prescription", url: "/my-prescriptions" },
    { name: "Medicine Ordering", url: "", pick: "order" },
  ] },
  { title: "Partner Pages", items: [
    { name: "Doctor Dashboard", url: "/doctor-dashboard" },
    { name: "Nurse Dashboard", url: "/nurse-dashboard" },
    { name: "Pharmacy Dashboard", url: "/pharmacy-dashboard" },
    { name: "Laboratory Dashboard", url: "/lab-dashboard" },
    { name: "Join as Doctor", url: "/join-as-doctor" },
    { name: "Join as Nurse", url: "/join-as-nurse" },
    { name: "Join as Pharmacy", url: "/join-as-pharmacy" },
    { name: "Join as Lab", url: "/join-as-lab" },
  ] },
];
