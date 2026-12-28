// Builds a promotional email exactly as the recipient gets it. The admin preview and the
// real send both use this file, so what the admin sees is what is sent.
import { escapeHtml } from "../html.ts";
import { ROLE_SINGLE, type Role } from "./audience.ts";

export const SITE = "https://www.mypaklabs.com";
export const SENDER_EMAIL = "support@mypaklabs.com";
const LOGO = `${SITE}/favicon.png`;
const NAVY = "#0b3b5a";

export type Design = {
  banner_url?: string; banner_alt?: string; banner_width?: number;
  heading?: string; subheading?: string; body_html?: string; extra_html?: string;
  offer_heading?: string; discount?: string; offer_description?: string; offer_expiry?: string;
  feature_heading?: string; feature_description?: string;
  cta_text?: string; signoff?: string; footer?: string;
  button_color?: string; button_shape?: "rounded" | "pill" | "square";
};
export type CampaignLink = { name?: string; url?: string };
export type CampaignContent = {
  name?: string; subject?: string; preview_text?: string; design?: Design; link?: CampaignLink;
};
export type Settings = {
  sender_name?: string; reply_to?: string; footer?: string; default_banner?: string | null;
  button_color?: string; website_link?: string; app_link?: string;
};
export type Reader = {
  name?: string; email?: string; city?: string; roles?: Role[]; registered_at?: string | null; lab_name?: string;
};
export type MailLinks = { cta: string; banner: string; unsubscribe: string; pixel?: string };

export const VARIABLES = [
  "first_name", "full_name", "email", "city", "account_role", "registration_date", "laboratory_name", "doctor_name",
  "campaign_name", "offer_heading", "discount_percentage", "offer_expiry_date", "feature_heading",
  "feature_description", "app_link", "website_link",
] as const;

const hex = (value: unknown, fallback: string) => (/^#[0-9a-f]{6}$/i.test(String(value ?? "")) ? String(value) : fallback);
/** Only web addresses may be used as links in an email. */
export const safeUrl = (value: unknown, fallback = SITE): string => {
  const text = String(value ?? "").trim();
  if (text.startsWith("/") && !text.startsWith("//")) return `${SITE}${text}`;
  try {
    const url = new URL(text);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : fallback;
  } catch { return fallback; }
};

const date = (iso?: string | null): string => {
  const parsed = iso ? new Date(iso) : null;
  if (!parsed || Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleDateString("en-GB", { timeZone: "Asia/Karachi", day: "numeric", month: "long", year: "numeric" });
};

/** The value of every placeholder for one reader; an empty value gets a friendly fallback, never the raw {{name}}. */
export function variables(content: CampaignContent, reader: Reader, settings: Settings): Record<string, string> {
  const design = content.design ?? {};
  const full = (reader.name ?? "").trim().replace(/^dr\.?\s+/i, "");
  const role = reader.roles?.find((item) => item !== "customer") ?? reader.roles?.[0];
  const or = (value: unknown, fallback: string) => String(value ?? "").trim() || fallback;
  return {
    first_name: or(full.split(/\s+/)[0], "Customer"),
    full_name: or(full, "Customer"),
    email: or(reader.email, ""),
    city: or(reader.city, "your city"),
    account_role: role ? ROLE_SINGLE[role] : "Member",
    registration_date: or(date(reader.registered_at), "recently"),
    laboratory_name: or(reader.lab_name, "your laboratory"),
    doctor_name: or(full, "Doctor"),
    campaign_name: or(content.name, "MyPakLabs"),
    offer_heading: or(design.offer_heading, "Special Offer"),
    discount_percentage: or(String(design.discount ?? "").replace(/%/g, ""), "0"),
    offer_expiry_date: or(design.offer_expiry, "Limited time"),
    feature_heading: or(design.feature_heading, "New on MyPakLabs"),
    feature_description: or(design.feature_description, ""),
    app_link: safeUrl(settings.app_link, `${SITE}/download`),
    website_link: safeUrl(settings.website_link, SITE),
  };
}

/** Replaces {{placeholders}}; unknown ones are removed. `encode` escapes the values for HTML. */
export const fill = (text: unknown, vars: Record<string, string>, encode: (v: string) => string = (v) => v): string =>
  String(text ?? "").replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (_m, name: string) => encode(vars[name.toLowerCase()] ?? ""));

const ALLOWED = new Set(["b", "strong", "i", "em", "u", "p", "br", "ul", "ol", "li", "a", "span", "div", "font", "h2", "h3"]);
const STYLE = /^(text-align:\s*(left|center|right|justify)|color:\s*(#[0-9a-f]{3,8}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\))|font-size:\s*(\d{1,2}px|x-small|small|medium|large|x-large|xx-large)|font-weight:\s*(bold|normal|[1-9]00)|font-style:\s*italic|text-decoration(-line)?:\s*underline)$/i;
const attribute = (source: string, name: string): string | null => {
  const match = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(source);
  return match ? (match[2] ?? match[3] ?? match[4] ?? "") : null;
};
const decodeEntities = (value: string) =>
  value.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

/** Keeps only simple formatting (bold, lists, links, colour, size, alignment) from the text editor. */
export function sanitizeRich(html: unknown): string {
  return String(html ?? "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|iframe|object|embed|svg|math|head|title|textarea)\b[\s\S]*?(<\/\1\s*>|$)/gi, "")
    .replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g, (tagText, rawName: string, rest: string) => {
      const name = rawName.toLowerCase();
      if (!ALLOWED.has(name)) return "";
      if (tagText.startsWith("</")) return `</${name}>`;
      if (name === "br") return "<br>";
      const attrs: string[] = [];
      const styles = (attribute(rest, "style") ?? "").split(";").map((item) => item.trim()).filter((item) => STYLE.test(item));
      if (name === "font") {
        const color = attribute(rest, "color");
        if (color && /^#[0-9a-f]{3,8}$/i.test(color)) styles.push(`color:${color}`);
        const size = Number(attribute(rest, "size"));
        if (size >= 1 && size <= 7) styles.push(`font-size:${[10, 13, 15, 18, 22, 28, 34][size - 1]}px`);
      }
      const align = attribute(rest, "align");
      if (align && /^(left|center|right|justify)$/i.test(align)) styles.push(`text-align:${align.toLowerCase()}`);
      if (name === "a") {
        const href = decodeEntities(attribute(rest, "href") ?? "");
        const safe = /^mailto:[^\s"'<>]+$/i.test(href) ? href : safeUrl(href, "");
        if (!safe) return "<a>";
        attrs.push(`href="${escapeHtml(safe)}"`, 'target="_blank"');
        styles.push("color:#0096b4");
      }
      if (styles.length) attrs.push(`style="${styles.join(";")}"`);
      const out = name === "font" ? "span" : name;
      return `<${out}${attrs.length ? " " + attrs.join(" ") : ""}>`;
    })
    .replace(/<\/font>/g, "</span>");
}

/** A readable plain-text copy of formatted text. */
export const richToText = (html: string): string =>
  decodeEntities(
    sanitizeRich(html)
      .replace(/<li[^>]*>/g, "\n- ").replace(/<br>/g, "\n").replace(/<\/(p|div|ul|ol|h2|h3)>/g, "\n")
      .replace(/<a [^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g, "$2 ($1)")
      .replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " "),
  ).replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

export type RenderedMail = { subject: string; html: string; text: string };

export function renderCampaign(content: CampaignContent, reader: Reader, links: MailLinks, settings: Settings = {}): RenderedMail {
  const design = content.design ?? {};
  const vars = variables(content, reader, settings);
  const plain = (value: unknown) => fill(value, vars).trim();
  const e = escapeHtml;
  const esc = (value: unknown) => e(plain(value));
  const rich = (value: unknown) => fill(sanitizeRich(value), vars, e);
  const color = hex(design.button_color || settings.button_color, "#00b4d8");
  const radius = design.button_shape === "square" ? "2px" : design.button_shape === "pill" ? "999px" : "8px";
  const subject = (plain(content.subject).replace(/[\r\n]+/g, " ") || "News from MyPakLabs").slice(0, 150);
  const preview = plain(content.preview_text);
  const banner = String(design.banner_url || settings.default_banner || "").trim();
  const bannerUrl = banner ? safeUrl(banner, "") : "";
  const width = [50, 75, 100].includes(Number(design.banner_width)) ? Number(design.banner_width) : 100;
  const cta = plain(design.cta_text);
  const footer = plain(design.footer || settings.footer) || "Trusted Healthcare – Book with Confidence.";
  const hasOffer = Boolean(plain(design.offer_heading) || plain(design.discount) || plain(design.offer_description));
  const hasFeature = Boolean(plain(design.feature_heading) || plain(design.feature_description));
  const discount = plain(design.discount).replace(/%/g, "");
  const prose = "color:#2c4557;font-size:15px;line-height:1.65;";

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(subject)}</title>
<style>p{margin:0 0 14px}ul,ol{margin:0 0 14px;padding-left:22px}li{margin:0 0 6px}img{max-width:100%}
@media (max-width:620px){.mpl-pad{padding:20px 16px !important}.mpl-h1{font-size:21px !important}}</style></head>
<body style="margin:0;padding:0;background:#ffffff;font-family:'Plus Jakarta Sans',Arial,Helvetica,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${e(preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;"><tr><td align="center" style="padding:20px 10px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;border:1px solid #e6f1f5;border-radius:14px;overflow:hidden;">
  <tr><td style="background:${NAVY};background:linear-gradient(135deg,${NAVY},#00b4d8);padding:20px 28px;">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
      <td><img src="${LOGO}" width="44" height="44" alt="MyPakLabs" style="display:block;border-radius:10px;"></td>
      <td style="padding-left:12px;color:#ffffff;font-size:20px;font-weight:800;">MyPakLabs
        <div style="font-size:12px;font-weight:500;opacity:.9;">Trusted Healthcare – Book with Confidence</div></td>
    </tr></table>
  </td></tr>
  ${bannerUrl ? `<tr><td align="center" style="padding:${width === 100 ? "0" : "20px 20px 0"};">
    <a href="${e(links.banner)}" target="_blank"><img src="${e(bannerUrl)}" alt="${esc(design.banner_alt) || "MyPakLabs promotion"}" width="${Math.round(600 * width / 100)}" style="display:block;width:${width}%;max-width:100%;height:auto;border:0;${width === 100 ? "" : "border-radius:10px;"}"></a>
  </td></tr>` : ""}
  <tr><td class="mpl-pad" style="padding:28px;">
    ${plain(design.heading) ? `<h1 class="mpl-h1" style="margin:0 0 8px;color:${NAVY};font-size:24px;line-height:1.3;">${esc(design.heading)}</h1>` : ""}
    ${plain(design.subheading) ? `<p style="margin:0 0 18px;color:#0096b4;font-size:16px;font-weight:600;line-height:1.5;">${esc(design.subheading)}</p>` : ""}
    <div style="${prose}">${rich(design.body_html)}</div>
    ${hasFeature ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 18px;"><tr><td style="background:#f0fafd;border-left:4px solid #00b4d8;border-radius:8px;padding:16px 18px;">
      <div style="color:#0096b4;font-size:12px;font-weight:700;letter-spacing:.5px;text-transform:uppercase;">What's new</div>
      <div style="color:${NAVY};font-size:18px;font-weight:800;margin-top:4px;">${e(vars.feature_heading)}</div>
      ${vars.feature_description ? `<div style="${prose}margin-top:6px;">${e(vars.feature_description)}</div>` : ""}
    </td></tr></table>` : ""}
    ${hasOffer ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 18px;"><tr><td align="center" style="background:#fff7e6;border:2px dashed #f59e0b;border-radius:12px;padding:20px;">
      <div style="color:#92400e;font-size:16px;font-weight:700;">${e(vars.offer_heading)}</div>
      ${discount ? `<div style="color:#b45309;font-size:38px;font-weight:800;line-height:1.2;margin-top:4px;">${e(discount)}% OFF</div>` : ""}
      ${plain(design.offer_description) ? `<div style="${prose}margin-top:8px;">${esc(design.offer_description)}</div>` : ""}
      ${plain(design.offer_expiry) ? `<div style="color:#92400e;font-size:13px;margin-top:8px;">Offer validity: ${esc(design.offer_expiry)} · Terms and conditions apply.</div>` : ""}
    </td></tr></table>` : ""}
    ${plain(design.extra_html) ? `<div style="${prose}">${rich(design.extra_html)}</div>` : ""}
    ${cta ? `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:22px auto 10px;"><tr><td style="background:${color};border-radius:${radius};">
      <a href="${e(links.cta)}" target="_blank" style="display:inline-block;padding:14px 32px;color:#ffffff;font-size:16px;font-weight:700;text-decoration:none;">${e(cta)}</a>
    </td></tr></table>` : ""}
    ${plain(design.signoff) ? `<p style="margin:22px 0 0;color:${NAVY};font-size:15px;font-weight:700;">${esc(design.signoff)}</p>` : ""}
  </td></tr>
  <tr><td style="background:#f4fafc;padding:18px 28px;color:#6b8191;font-size:12px;line-height:1.7;">
    ${e(footer)}<br>
    MyPakLabs · <a href="${e(vars.website_link)}" style="color:#0096b4;text-decoration:none;">www.mypaklabs.com</a> ·
    <a href="mailto:${SENDER_EMAIL}" style="color:#0096b4;text-decoration:none;">${SENDER_EMAIL}</a> · +92 316 7523434<br>
    You are receiving this promotional email because you have a MyPakLabs account.
    <a href="${e(links.unsubscribe)}" style="color:#6b8191;text-decoration:underline;">Unsubscribe or manage email preferences</a>.
  </td></tr>
</table>
</td></tr></table>
${links.pixel ? `<img src="${e(links.pixel)}" width="1" height="1" alt="" style="display:block;border:0;width:1px;height:1px;">` : ""}
</body></html>`;

  const text = [
    plain(design.heading), plain(design.subheading), richToText(fill(design.body_html, vars)),
    hasFeature ? `What's new: ${vars.feature_heading}\n${vars.feature_description}`.trim() : "",
    hasOffer ? [vars.offer_heading, discount ? `${discount}% OFF` : "", plain(design.offer_description),
      plain(design.offer_expiry) ? `Offer validity: ${plain(design.offer_expiry)}. Terms and conditions apply.` : ""].filter(Boolean).join("\n") : "",
    richToText(fill(design.extra_html, vars)),
    cta ? `${cta}: ${links.cta}` : "",
    plain(design.signoff),
    `--\n${footer}\nMyPakLabs · ${vars.website_link} · ${SENDER_EMAIL}\nUnsubscribe: ${links.unsubscribe}`,
  ].filter(Boolean).join("\n\n");

  return { subject, html, text };
}
