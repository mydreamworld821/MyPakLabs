/** Places a "directions" link saved by a pharmacy may point to. */
const MAP_HOSTS = ["google.com", "www.google.com", "maps.google.com", "maps.app.goo.gl", "goo.gl", "g.co"];

/** The saved link when it really is a Google Maps link, otherwise null. */
export const googleMapsLink = (value: string | null | undefined): string | null => {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password) return null;
    const host = url.hostname.toLowerCase();
    if (!MAP_HOSTS.includes(host) && !/^(www\.|maps\.)?google\.[a-z.]{2,6}$/.test(host)) return null;
    if (host === "goo.gl" && !url.pathname.startsWith("/maps")) return null;
    if (/^(www\.)?google\./.test(host) && !url.pathname.startsWith("/maps")) return null;
    return url.toString();
  } catch {
    return null;
  }
};

/** A page inside this app ("/my-bookings"), or "/" when the link points anywhere else. */
export const appPath = (value: unknown): string =>
  typeof value === "string" && /^\/(?![/\\])[^\s\\]*$/.test(value) ? value : "/";
