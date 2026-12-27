// To a new user: welcome to MyPakLabs.
import { button, e, layout, paragraph, pkt, row, SITE, subjectText, table, type Payload, type Rendered } from "./layout.ts";

const item = (title: string, text: string) =>
  `<tr><td style="padding:8px 0;color:#2c4557;font-size:14px;line-height:1.5;"><strong style="color:#0b3b5a;">${e(title)}</strong> — ${e(text)}</td></tr>`;

export function welcome(p: Payload): Rendered {
  const name = subjectText(p.name, "there");
  return {
    subject: "Welcome to MyPakLabs",
    html: layout({
      title: `Welcome to MyPakLabs, ${name}!`,
      preview: "Your account is ready. Book lab tests, doctors, nurses and medicines in one place.",
      body: [
        paragraph("Your account has been created successfully. You can now use every MyPakLabs service with your Google account."),
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 10px;">
          ${item("Lab tests", "discounted tests from trusted labs across Pakistan")}
          ${item("Doctors", "book in-clinic visits or video consultations")}
          ${item("Home nursing", "scheduled visits and emergency nursing at home")}
          ${item("Pharmacy", "order medicines from stores near you")}
        </table>`,
        table([row("Account email", p.email), row("Registered on", pkt(p.registered_at as string))]),
        button("Go to MyPakLabs", SITE),
        paragraph(`<span style="font-size:13px;color:#6b8191;">If you did not create this account, please contact support@mypaklabs.com.</span>`),
      ].join(""),
    }),
  };
}
