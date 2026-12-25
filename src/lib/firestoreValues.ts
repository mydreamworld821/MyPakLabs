/**
 * Records saved by the mobile app can hold Firebase date objects where the website saves text.
 * Every screen expects text dates, so each record is converted when it is read.
 */
export const plainValue = (value: unknown): unknown => {
  if (value === null || typeof value !== "object") return value;
  const toDate = (value as { toDate?: unknown }).toDate;
  if (typeof toDate === "function") return (toDate.call(value) as Date).toISOString();
  if (Array.isArray(value)) return value.map(plainValue);
  if (Object.getPrototypeOf(value) !== Object.prototype) return value;
  return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, plainValue(inner)]));
};

export const plainRow = <T extends Record<string, any>>(row: T): T => plainValue(row) as T;
