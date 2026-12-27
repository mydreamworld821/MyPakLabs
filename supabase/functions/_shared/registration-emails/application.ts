// Shared wording for the three application emails; each template supplies its own details.
import { badge, button, layout, paragraph, pkt, row, SITE, subjectText, table, type Audience, type Payload, type Rendered } from "./layout.ts";

export function application(options: {
  audience: Audience; payload: Payload; role: string; nameKey: string; greeting: string;
  adminPath: string; statusPath: string; details: string[];
}): Rendered {
  const { audience, payload: p, role } = options;
  const name = subjectText(p[options.nameKey], role);
  const details = table([
    ...options.details,
    row("Submitted on", pkt(p.submitted_at as string)),
    row("Application ID", p.application_id),
  ]);
  if (audience === "admin") {
    return {
      subject: `New ${role} application: ${name}`,
      html: layout({
        title: `New ${role} application`,
        preview: `${name} applied to join MyPakLabs as a ${role.toLowerCase()}. Review needed.`,
        body: [
          paragraph(badge("PENDING REVIEW")),
          paragraph(`A new ${role.toLowerCase()} application was submitted and is waiting for your review.`),
          details,
          button("Review Application", `${SITE}${options.adminPath}`),
        ].join(""),
      }),
    };
  }
  return {
    subject: `We received your ${role} application – MyPakLabs`,
    html: layout({
      title: "Application received",
      preview: `Thank you for applying to join MyPakLabs as a ${role.toLowerCase()}. We are reviewing your details.`,
      body: [
        paragraph(`Dear ${options.greeting},`),
        paragraph(`Thank you for applying to join MyPakLabs as a <strong>${role}</strong>. We have received your application and our team is reviewing your details and documents.`),
        paragraph(`${badge("UNDER REVIEW")}`),
        details,
        paragraph("<strong>What happens next?</strong><br>1. Our team verifies your details and documents.<br>2. You will be notified once your application is approved.<br>3. After approval, your dashboard appears in your MyPakLabs menu."),
        button("Check Application Status", `${SITE}${options.statusPath}`),
        paragraph(`<span style="font-size:13px;color:#6b8191;">Questions? Reply to this email or write to support@mypaklabs.com.</span>`),
      ].join(""),
    }),
  };
}
