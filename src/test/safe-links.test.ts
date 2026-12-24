import { describe, expect, it } from "vitest";
import { appPath, googleMapsLink } from "@/lib/safeLinks";
import { appPath as serverAppPath } from "../../supabase/functions/send-fcm-notification/content";
import { basicKeywords, cleanTerm, cleanTerms } from "../../supabase/functions/intelligent-search/terms";
import { escapeDeep, escapeHtml, unescapeHtml } from "../../supabase/functions/_shared/html";

describe("pharmacy directions links", () => {
  it("opens real Google Maps links", () => {
    expect(googleMapsLink("https://maps.app.goo.gl/abc123")).toBe("https://maps.app.goo.gl/abc123");
    expect(googleMapsLink("https://www.google.com/maps/place/Lahore")).toContain("google.com/maps");
    expect(googleMapsLink("https://maps.google.com/?q=31.5,74.3")).toContain("maps.google.com");
  });
  it("refuses links to any other site", () => {
    expect(googleMapsLink("https://evil.example/maps")).toBeNull();
    expect(googleMapsLink("https://google.com.evil.example/maps")).toBeNull();
    expect(googleMapsLink("https://www.google.com/url?q=https://evil.example")).toBeNull();
    expect(googleMapsLink("javascript:alert(1)")).toBeNull();
    expect(googleMapsLink("http://maps.google.com/")).toBeNull();
    expect(googleMapsLink(null)).toBeNull();
  });
});

describe("notification links", () => {
  it("keeps links inside the app", () => {
    expect(appPath("/my-bookings")).toBe("/my-bookings");
    expect(serverAppPath("/chat/123?x=1")).toBe("/chat/123?x=1");
  });
  it("never opens another site", () => {
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", 5, undefined]) {
      expect(appPath(bad)).toBe("/");
      expect(serverAppPath(bad)).toBeNull();
    }
  });
});

describe("search words", () => {
  it("removes characters that could change a database filter", () => {
    expect(cleanTerm("cbc%,status.neq.approved)")).toBe("cbc status neq approved");
    expect(cleanTerms(["a", "{x}", "Heart, Doctor", "heart doctor"])).toEqual(["heart doctor"]);
  });
  it("understands everyday phrases without the AI service", () => {
    expect(basicKeywords("Heart doctor")).toEqual(expect.arrayContaining(["heart doctor", "cardiologist"]));
  });
});

describe("text placed in emails", () => {
  it("is shown as text, never as markup", () => {
    expect(escapeHtml(`<a href="x">Ali & 'Sons'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;Ali &amp; &#39;Sons&#39;&lt;/a&gt;");
    expect(escapeDeep({ name: "<b>A</b>", fee: 500, tests: [{ name: "<i>" }] })).toEqual({ name: "&lt;b&gt;A&lt;/b&gt;", fee: 500, tests: [{ name: "&lt;i&gt;" }] });
    expect(unescapeHtml(escapeHtml("Ali & Sons"))).toBe("Ali & Sons");
  });
});
