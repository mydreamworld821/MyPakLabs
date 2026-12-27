// Nurse application: one version for the admin, one for the nurse.
import { application } from "./application.ts";
import { e, row, type Audience, type Payload, type Rendered } from "./layout.ts";

export const nurseApplication = (p: Payload, audience: Audience): Rendered =>
  application({
    audience, payload: p, role: "Nurse", nameKey: "full_name",
    greeting: e(p.full_name), adminPath: "/admin/nurses", statusPath: "/nurse-register",
    details: [
      row("Nurse", p.full_name), row("Qualification", p.qualification), row("PNC number", p.pnc_number),
      row("Experience", p.experience_years != null ? `${p.experience_years} years` : ""),
      row("Services", p.services_offered), row("City", p.city), row("Area of service", p.area_of_service),
      row("Per visit fee", p.per_visit_fee != null ? `PKR ${p.per_visit_fee}` : ""),
      row("Emergency available", p.emergency_available ? "Yes" : "No"),
      row("Phone", p.phone), row("Email", p.email),
    ],
  });
