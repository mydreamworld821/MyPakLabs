// Pharmacy application: one version for the admin, one for the applicant.
import { application } from "./application.ts";
import { e, row, type Audience, type Payload, type Rendered } from "./layout.ts";

export const pharmacyApplication = (p: Payload, audience: Audience): Rendered =>
  application({
    audience, payload: p, role: "Pharmacy", nameKey: "name",
    greeting: e(p.owner_name), adminPath: "/admin/medical-stores", statusPath: "/pharmacy-register",
    details: [
      row("Pharmacy", p.name), row("Owner", p.owner_name), row("License number", p.license_number),
      row("City", p.city), row("Area", p.area), row("Address", p.full_address),
      row("Home delivery", p.delivery_available ? "Yes" : "No"),
      row("Open 24 hours", p.is_24_hours ? "Yes" : "No"),
      row("Phone", p.phone), row("Email", p.email),
    ],
  });
