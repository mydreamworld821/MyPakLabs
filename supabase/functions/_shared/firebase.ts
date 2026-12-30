// Reads one record from Firebase with the caller's own token, so Firebase rules still apply.
const FIREBASE_PROJECT_ID = "mypaklabs-4e035";

export async function firebaseRecord(
  token: string,
  table: string,
  id: string,
): Promise<Record<string, string | number> | null> {
  const response = await fetch(
    `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/default/documents/${table}/${encodeURIComponent(id)}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!response.ok) return null;
  const fields = (await response.json())?.fields ?? {};
  const out: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(fields as Record<string, Record<string, unknown>>)) {
    if (typeof value?.stringValue === "string") out[key] = value.stringValue;
    else if (value?.integerValue !== undefined) out[key] = Number(value.integerValue);
    else if (typeof value?.doubleValue === "number") out[key] = value.doubleValue;
  }
  return out;
}

/** The price agreed for a visit, when the booking carries a valid one. */
export const offeredPrice = (booking: Record<string, string | number>): number | null => {
  const price = booking.offered_price;
  return typeof price === "number" && Number.isFinite(price) && price > 0 && price <= 1_000_000 ? price : null;
};

// deno-lint-ignore no-explicit-any
export const decode = (value: any): unknown => {
  if (!value || typeof value !== "object") return null;
  if ("stringValue" in value) return value.stringValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return value.doubleValue;
  if ("booleanValue" in value) return value.booleanValue;
  if ("timestampValue" in value) return value.timestampValue;
  if ("arrayValue" in value) return (value.arrayValue?.values ?? []).map(decode);
  if ("mapValue" in value) {
    return Object.fromEntries(Object.entries(value.mapValue?.fields ?? {}).map(([key, item]) => [key, decode(item)]));
  }
  return null;
};

/** Reads one whole record (lists and nested values included) with the caller's own token. */
export async function firebaseDocument(token: string, table: string, id: string): Promise<Record<string, unknown> | null> {
  const response = await fetch(
    `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/default/documents/${table}/${encodeURIComponent(id)}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!response.ok) return null;
  return decode({ mapValue: { fields: (await response.json())?.fields ?? {} } }) as Record<string, unknown>;
}
