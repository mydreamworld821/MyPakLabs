// Shared MyPakLabs look for every registration email. Values passed to row() and the
// templates are escaped here, so text typed by people is never read as markup.
import { escapeHtml } from "../html.ts";

export const SITE = "https://www.mypaklabs.com";
const LOGO = `${SITE}/favicon.png`;
const CYAN = "#00b4d8";
const NAVY = "#0b3b5a";

export const e = escapeHtml;

/** A date and time shown in Pakistan Standard Time. */
export const pkt = (iso?: string | null): string => {
  const date = iso ? new Date(iso) : new Date();
  const safe = Number.isNaN(date.getTime()) ? new Date() : date;
  return `${safe.toLocaleString("en-GB", {
    timeZone: "Asia/Karachi", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true,
  })} PKT`;
};

export const row = (label: string, value: unknown): string => {
  const text = Array.isArray(value) ? value.filter(Boolean).join(", ") : value;
  if (text === null || text === undefined || text === "") return "";
  return `<tr>
    <td style="padding:9px 12px;border-bottom:1px solid #e6f1f5;color:#5b7083;font-size:13px;width:42%;vertical-align:top;">${e(label)}</td>
    <td style="padding:9px 12px;border-bottom:1px solid #e6f1f5;color:#0f2b3d;font-size:14px;font-weight:600;word-break:break-word;">${e(text)}</td>
  </tr>`;
};

export const table = (rows: string[]): string =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e6f1f5;border-radius:10px;border-collapse:separate;overflow:hidden;margin:18px 0;">${rows.join("")}</table>`;

export const button = (label: string, href: string): string =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 6px;"><tr><td style="background:${CYAN};border-radius:8px;">
    <a href="${e(href)}" style="display:inline-block;padding:12px 26px;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;">${e(label)}</a>
  </td></tr></table>`;

export const paragraph = (text: string): string =>
  `<p style="margin:0 0 14px;color:#2c4557;font-size:15px;line-height:1.6;">${text}</p>`;

export const badge = (text: string, color = "#b45309", background = "#fef3c7"): string =>
  `<span style="display:inline-block;padding:4px 12px;border-radius:999px;background:${background};color:${color};font-size:12px;font-weight:700;letter-spacing:.3px;">${e(text)}</span>`;

export function layout(options: { title: string; preview: string; body: string }): string {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(options.title)}</title></head>
<body style="margin:0;padding:0;background:#ffffff;font-family:'Plus Jakarta Sans',Arial,Helvetica,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${e(options.preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;"><tr><td align="center" style="padding:24px 12px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;border:1px solid #e6f1f5;border-radius:14px;overflow:hidden;">
    <tr><td style="background:${NAVY};background:linear-gradient(135deg,${NAVY},${CYAN});padding:22px 28px;">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td><img src="${LOGO}" width="44" height="44" alt="MyPakLabs" style="display:block;border-radius:10px;"></td>
        <td style="padding-left:12px;color:#ffffff;font-size:20px;font-weight:800;">MyPakLabs
          <div style="font-size:12px;font-weight:500;opacity:.9;">Your trusted healthcare partner</div></td>
      </tr></table>
    </td></tr>
    <tr><td style="padding:28px;">
      <h1 style="margin:0 0 14px;color:${NAVY};font-size:21px;line-height:1.3;">${e(options.title)}</h1>
      ${options.body}
    </td></tr>
    <tr><td style="background:#f4fafc;padding:18px 28px;color:#6b8191;font-size:12px;line-height:1.6;">
      MyPakLabs · <a href="${SITE}" style="color:${CYAN};text-decoration:none;">www.mypaklabs.com</a><br>
      Support: <a href="mailto:support@mypaklabs.com" style="color:${CYAN};text-decoration:none;">support@mypaklabs.com</a> · +92 316 7523434
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}

export type Payload = Record<string, unknown>;
export type Audience = "admin" | "user";
export type Rendered = { subject: string; html: string };
/** Subject lines are plain text: one line, no line breaks. */
export const subjectText = (value: unknown, fallback: string): string =>
  (String(value ?? "").replace(/[\r\n]+/g, " ").trim() || fallback).slice(0, 80);
