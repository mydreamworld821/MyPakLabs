// To the admin: a new account was created.
import { badge, button, layout, paragraph, pkt, row, SITE, subjectText, table, type Payload, type Rendered } from "./layout.ts";

export function newUserAdmin(p: Payload): Rendered {
  const name = subjectText(p.name, "New user");
  return {
    subject: `New user registered: ${name}`,
    html: layout({
      title: "New user registration",
      preview: `${name} just created a MyPakLabs account.`,
      body: [
        paragraph(`${badge("NEW ACCOUNT", "#075985", "#e0f2fe")}`),
        paragraph("A new person has just created an account on MyPakLabs."),
        table([
          row("Name", p.name || "Not provided"),
          row("Email", p.email),
          row("Signed up with", p.method),
          row("Registered on", pkt(p.registered_at as string)),
          row("Account ID", p.uid),
        ]),
        button("Open Users in Admin Panel", `${SITE}/admin/users`),
      ].join(""),
    }),
  };
}
