import { describe, expect, it } from "vitest";
import { audienceCounts, buildAudience, selectRecipients } from "../../supabase/functions/_shared/marketing/audience";
import { fill, renderCampaign, safeUrl, sanitizeRich, variables } from "../../supabase/functions/_shared/marketing/render";
import { CAMPAIGN_TEMPLATES } from "../../supabase/functions/_shared/marketing/templates";
import { scheduledMoment } from "@/lib/marketing";

const people = buildAudience({
  accounts: [
    { uid: "u1", email: "Ahmed@Example.com", name: "Ahmed Khan" },
    { uid: "u2", email: "sara@example.com", name: "Sara" },
    { uid: "u3", email: "ali@example.com", name: "Ali" },
    { uid: "u4", email: "gone@example.com", name: "Gone" },
    { uid: "u5", email: "", name: "No Email" },
    { uid: "u6", email: "off@example.com", name: "Off", disabled: true },
  ],
  nurses: [{ firebase_uid: "u2", email: "other@example.com", name: "Sara Malik", city: "Lahore", status: "approved" }],
  doctors: [
    { firebase_uid: "u2", email: "sara@example.com", name: "Dr Sara", status: "approved" },
    { firebase_uid: "u3", name: "Dr Ali", city: "Rawalpindi", status: "pending" },
  ],
  labs: [{ firebase_uid: null, email: "lab@example.com", name: "Hina", lab_name: "City Lab", status: "approved" }],
  suppressed: ["GONE@example.com"],
});
const emails = (list: { email: string }[]) => list.map((person) => person.email).sort();

describe("promotional email audience", () => {
  it("treats an account with no provider role as a general customer, and providers never as customers", () => {
    expect(emails(people.filter((person) => person.roles.includes("customer")))).toEqual(["", "ahmed@example.com", "gone@example.com", "off@example.com"]);
    expect(people.find((person) => person.email === "sara@example.com")!.roles.sort()).toEqual(["doctor", "nurse"]);
  });

  it("leaves out unsubscribed, invalid and disabled addresses", () => {
    expect(emails(selectRecipients(people, { roles: ["customer"] }))).toEqual(["ahmed@example.com"]);
    const counts = audienceCounts(people);
    expect(counts).toMatchObject({ registered: 7, eligible: 4, unsubscribed: 1, invalid: 1, disabled: 1 });
    expect(counts.byRole.customer).toEqual({ total: 4, eligible: 1 });
  });

  it("sends one email to a person who has several provider roles", () => {
    expect(emails(selectRecipients(people, { roles: ["nurse", "doctor", "lab"] }))).toEqual(["ali@example.com", "lab@example.com", "sara@example.com"]);
  });

  it("sends only to the hand-picked people when individuals were selected", () => {
    expect(emails(selectRecipients(people, { roles: ["doctor", "customer"], emails: ["ALI@example.com", "gone@example.com", "stranger@example.com"] })))
      .toEqual(["ali@example.com"]);
  });

  it("sends to nobody when no category is chosen", () => {
    expect(selectRecipients(people, { roles: [] })).toEqual([]);
  });
});

describe("promotional email content", () => {
  const links = { cta: "https://x.test/c", banner: "https://x.test/b", unsubscribe: "https://www.mypaklabs.com/email-preferences?t=abc" };

  it("fills placeholders per person and never shows a raw placeholder", () => {
    const vars = variables({ name: "Winter" }, { name: "Dr. Ali Raza", city: "" }, {});
    expect(vars.first_name).toBe("Ali");
    expect(vars.city).toBe("your city");
    expect(fill("Dear {{first_name}} {{ unknown_thing }}!", vars)).toBe("Dear Ali !");
    expect(variables({}, {}, {}).first_name).toBe("Customer");
  });

  it("shows no unsubscribe or email preference option, but the sender's contact address and the button link, in every email", () => {
    for (const template of CAMPAIGN_TEMPLATES) {
      const mail = renderCampaign({ name: template.name, subject: template.subject, design: template.design, link: template.link }, { name: "Sara Malik" }, links);
      expect(mail.html).not.toContain(links.unsubscribe);
      expect(mail.text).not.toContain(links.unsubscribe);
      expect(mail.html.toLowerCase()).not.toContain("unsubscribe");
      expect(mail.html).toContain("support@mypaklabs.com");
      expect(mail.html).toContain(links.cta);
      expect(mail.html).not.toMatch(/\{\{/);
      expect(mail.html).toContain("Sara");
    }
  });

  it("shows the discount as a percentage in the offer", () => {
    const mail = renderCampaign({ subject: "Offer", design: { offer_heading: "Winter", discount: "25%", body_html: "<p>{{discount_percentage}}% for {{first_name}}</p>" } }, { name: "<b>Eve</b>" }, links);
    expect(mail.html).toContain("25% OFF");
    expect(mail.html).toContain("25% for &lt;b&gt;Eve&lt;/b&gt;");
  });

  it("keeps simple formatting and removes anything that could run code", () => {
    const clean = sanitizeRich('<p onclick="x()" style="color:#ff0000;position:fixed">Hi <b>there</b></p><script>alert(1)</script><img src=x onerror=y><a href="javascript:alert(1)">bad</a><a href="https://ok.test/a">ok</a>');
    expect(clean).not.toMatch(/script|onclick|onerror|javascript|position|<img/i);
    expect(clean).toContain('<p style="color:#ff0000">Hi <b>there</b></p>');
    expect(clean).toContain('href="https://ok.test/a"');
  });

  it("accepts only web addresses as links", () => {
    expect(safeUrl("/labs")).toBe("https://www.mypaklabs.com/labs");
    expect(safeUrl("https://example.com/x")).toBe("https://example.com/x");
    expect(safeUrl("javascript:alert(1)", "")).toBe("");
    expect(safeUrl("//evil.test", "")).toBe("");
  });
});

describe("campaign scheduling", () => {
  it("reads the chosen date and time in the chosen time zone", () => {
    expect(scheduledMoment("2027-01-15", "10:00", 5)).toBe("2027-01-15T05:00:00.000Z");
    expect(scheduledMoment("2027-01-15", "02:30", 5)).toBe("2027-01-14T21:30:00.000Z");
    expect(scheduledMoment("", "10:00", 5)).toBeNull();
  });
});
