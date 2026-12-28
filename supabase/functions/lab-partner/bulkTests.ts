// Reading and merging a lab's Excel test list. Kept free of runtime imports so the app,
// the backend and the tests all use the same rules.
import { discountedPrice, discountPercent } from "./pricing.ts";

export interface ImportRow { name: string; price: number | null; discount: number | null }
export interface SavedTest { price: number; discounted_price: number | null; is_available: boolean }

/** A number typed in a sheet ("1,500", "Rs. 500", " 20% "); empty or unreadable gives null. */
export const parseAmount = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const number = typeof value === "number" ? value : Number(String(value).replace(/[^0-9.]/g, ""));
  return String(value).replace(/[^0-9]/g, "") !== "" && Number.isFinite(number) && number >= 0 ? number : null;
};

const PRICE_WORDS = ["price", "rate", "amount", "fee", "cost", "charges"];

/** Finds the test name, price and discount columns from the sheet's headings. */
export const sheetColumns = (headings: string[]) => {
  const low = headings.map((heading) => heading.toLowerCase());
  const pick = (test: (heading: string) => boolean) => headings[low.findIndex(test)] ?? "";
  const discount = pick((h) => (h.includes("discount") || h.includes("%")) && !h.includes("price"));
  const price = pick((h) => PRICE_WORDS.some((word) => h.includes(word)) && !h.includes("discount") && !h.includes("%"));
  const name = pick((h) => h.includes("test") || h.includes("name") || h.includes("investigation"))
    || headings.find((heading) => heading !== price && heading !== discount) || "";
  return { name, price, discount };
};

/** Removes rows without a name and repeated names (the last one wins), ignoring letter case. */
export const uniqueRows = (rows: ImportRow[]): ImportRow[] => {
  const byName = new Map<string, ImportRow>();
  for (const row of rows) {
    const name = String(row.name ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
    if (!name) continue;
    const discount = row.discount == null ? null : Math.min(Math.max(row.discount, 0), 100);
    byName.set(name.toLowerCase(), { name, price: row.price, discount });
  }
  return [...byName.values()];
};

/** Turns the sheet's records into clean rows: only the test name is required. */
export const sheetRows = (records: Record<string, unknown>[]): ImportRow[] => {
  if (!records.length) return [];
  const columns = sheetColumns([...new Set(records.flatMap((record) => Object.keys(record)))]);
  if (!columns.name) return [];
  return uniqueRows(records.map((record) => ({
    name: String(record[columns.name] ?? ""),
    price: columns.price ? parseAmount(record[columns.price]) : null,
    discount: columns.discount ? parseAmount(record[columns.discount]) : null,
  })));
};

/**
 * The prices to save for one uploaded row. An empty price or discount keeps what the lab already has;
 * a brand-new test without a price is saved hidden until its price is added.
 */
export const mergeTest = (existing: SavedTest | null, row: ImportRow): SavedTest => {
  const price = row.price ?? existing?.price ?? 0;
  const percent = row.discount ?? (existing ? discountPercent(existing.price, existing.discounted_price) : 0);
  const sameAsBefore = existing && row.discount == null && price === existing.price;
  return {
    price,
    discounted_price: sameAsBefore ? existing.discounted_price : percent > 0 && price > 0 ? discountedPrice(price, percent) : null,
    is_available: price > 0 ? (existing && existing.price > 0 ? existing.is_available : true) : false,
  };
};
