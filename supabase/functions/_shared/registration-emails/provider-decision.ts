// The answer to an application (doctor, nurse, pharmacy or lab partner): approved, rejected,
// suspended, or an update with remarks from the review team. Sent to the applicant only.
import { badge, button, e, layout, paragraph, row, SITE, subjectText, table, type Payload, type Rendered } from "./layout.ts";

const WORDING: Record<string, { subject: string; title: string; badge: [string, string, string]; text: string }> = {
  approved: {
    subject: "approved", title: "Your application is approved",
    badge: ["APPROVED", "#166534", "#dcfce7"],
    text: "Good news! Your application to join MyPakLabs as a <strong>ROLE</strong> has been <strong>approved</strong>. Your dashboard is now in your MyPakLabs menu when you sign in with this Google account.",
  },
  rejected: {
    subject: "not approved", title: "Your application was not approved",
    badge: ["NOT APPROVED", "#991b1b", "#fee2e2"],
    text: "Thank you for applying to join MyPakLabs as a <strong>ROLE</strong>. After review, we could not approve your application at this time.",
  },
  suspended: {
    subject: "suspended", title: "Your account is suspended",
    badge: ["SUSPENDED", "#991b1b", "#fee2e2"],
    text: "Your MyPakLabs <strong>ROLE</strong> account has been <strong>suspended</strong>. Please contact our support team to resolve this.",
  },
  update: {
    subject: "update", title: "Update on your application",
    badge: ["UPDATE", "#075985", "#e0f2fe"],
    text: "Our review team has added an update to your MyPakLabs <strong>ROLE</strong> application.",
  },
};

export const providerDecision = (p: Payload): Rendered => {
  const role = subjectText(p.role, "Provider");
  const status = String(p.status ?? "");
  const wording = p.update === true || !WORDING[status] ? WORDING.update : WORDING[status];
  const notes = String(p.notes ?? "").trim();
  const details = (Array.isArray(p.details) ? p.details : [])
    .filter((item): item is [string, unknown] => Array.isArray(item) && item.length === 2)
    .map(([label, value]) => row(String(label), value));
  const rows = [row(role, p.name), row("Current status", status ? status[0].toUpperCase() + status.slice(1) : ""), ...details];
  return {
    subject: `${role} application ${wording.subject} – MyPakLabs`,
    html: layout({
      title: wording.title,
      preview: `${wording.title}. ${notes ? "Remarks from the MyPakLabs team are included." : ""}`,
      body: [
        paragraph(`Dear ${e(p.greeting || p.name || "Applicant")},`),
        paragraph(badge(...wording.badge)),
        paragraph(wording.text.replace("ROLE", e(role))),
        table(rows),
        notes
          ? `<div style="margin:0 0 16px;padding:14px 16px;border-left:4px solid #00b4d8;background:#f4fafc;border-radius:6px;">
              <div style="font-size:12px;font-weight:700;color:#5b7083;letter-spacing:.3px;margin-bottom:6px;">REMARKS FROM MYPAKLABS</div>
              <div style="font-size:14px;line-height:1.6;color:#0f2b3d;white-space:pre-wrap;">${e(notes)}</div>
            </div>`
          : "",
        status === "approved"
          ? button("Open your dashboard", `${SITE}${String(p.path ?? "/")}`)
          : button("Check application status", `${SITE}${String(p.status_path ?? p.path ?? "/")}`),
        paragraph(`<span style="font-size:13px;color:#6b8191;">Questions? Reply to this email or write to support@mypaklabs.com.</span>`),
      ].join(""),
    }),
  };
};
