// Lab partner application: one version for the admin, one for the applicant.
import { application } from "./application.ts";
import { e, row, type Audience, type Payload, type Rendered } from "./layout.ts";

export const labApplication = (p: Payload, audience: Audience): Rendered =>
  application({
    audience, payload: p, role: "Lab Partner", nameKey: "lab_name",
    greeting: e(p.applicant_name), adminPath: "/admin/lab-partners", statusPath: "/join-as-lab",
    details: [
      row("Lab", p.lab_name), row("Listing", p.kind === "existing" ? "Already listed on MyPakLabs" : "New lab"),
      row("Applicant", p.applicant_name), row("Role at the lab", p.designation),
      row("City", p.city), row("Address", p.address),
      row("Patient discount", `${p.patient_discount_percentage}%`),
      row("MyPakLabs share", `${p.share_percentage}%`),
      row("MOU signed by", p.mou_signed_name),
      row("Phone", p.phone), row("Email", p.email),
    ],
  });
