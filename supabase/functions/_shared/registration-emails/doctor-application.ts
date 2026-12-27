// Doctor application: one version for the admin, one for the doctor.
import { application } from "./application.ts";
import { e, row, type Audience, type Payload, type Rendered } from "./layout.ts";

export const doctorApplication = (p: Payload, audience: Audience): Rendered =>
  application({
    audience, payload: p, role: "Doctor", nameKey: "full_name",
    greeting: `Dr. ${e(p.full_name)}`, adminPath: "/admin/doctors", statusPath: "/doctor-register",
    details: [
      row("Doctor", p.full_name), row("Specialization", p.specialization), row("Qualification", p.qualification),
      row("Experience", p.experience_years != null ? `${p.experience_years} years` : ""),
      row("PMC number", p.pmc_number), row("Clinic", p.clinic_name), row("City", p.city),
      row("Consultation", p.consultation_type),
      row("Fee", p.consultation_fee != null ? `PKR ${p.consultation_fee}` : ""),
      row("Phone", p.phone), row("Email", p.email),
    ],
  });
