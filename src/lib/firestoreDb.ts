import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  type QueryConstraint,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { supabase } from "@/integrations/supabase/client";

/**
 * Firebase is the primary store for profiles and bookings.
 * `fdb.from(table)` keeps the call shape the screens already use
 * ({ data, error }, eq / order / single ...), so a screen moves to Firebase
 * by swapping the client for the tables listed in FIRESTORE_TABLES.
 */
export const FIRESTORE_TABLES = [
  "profiles",
  "orders",
  "appointments",
  "nurse_bookings",
  "medicine_orders",
  "prescriptions",
  "emergency_nursing_requests",
  "nurse_offers",
] as const;

type Row = Record<string, any>;
type Result<T> = { data: T; error: Error | null };
type Filter = { field: string; op: "==" | "!=" | "in"; value: unknown };

// Values the database used to fill in by itself when a row was created.
const TABLE_DEFAULTS: Record<string, () => Row> = {
  orders: () => ({ status: "pending", is_availed: false, discount_percentage: 0, tests: [] }),
  appointments: () => ({ status: "pending", consultation_type: "physical" }),
  nurse_bookings: () => ({ status: "pending" }),
  medicine_orders: () => ({ status: "pending", medicines: [] }),
  prescriptions: () => ({ status: "pending_review", approved_tests: [] }),
};

const clean = (row: Row): Row =>
  Object.fromEntries(Object.entries(row).filter(([, value]) => value !== undefined));

export const withDefaults = (table: string, row: Row, now = new Date().toISOString()): Row => ({
  id: crypto.randomUUID(),
  created_at: now,
  updated_at: now,
  ...(TABLE_DEFAULTS[table]?.() ?? {}),
  ...clean(row),
});

const toError = (error: unknown): Error => {
  const code = (error as { code?: string })?.code;
  if (code === "permission-denied") return new Error("You don't have permission to do this.");
  if (code === "unavailable") return new Error("You appear to be offline. Please try again.");
  return error instanceof Error ? error : new Error("Something went wrong. Please try again.");
};

const compare = (a: unknown, b: unknown) => {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  return a < b ? -1 : 1;
};

class Builder implements PromiseLike<Result<any>> {
  private filters: Filter[] = [];
  private sort: { field: string; ascending: boolean }[] = [];
  private max: number | null = null;
  private mode: "many" | "single" | "maybeSingle" = "many";
  private action: "select" | "insert" | "update" | "delete" = "select";
  private payload: Row | Row[] | null = null;

  constructor(private table: string) {}

  select(_columns?: string) { return this; }
  insert(rows: Row | Row[]) { this.action = "insert"; this.payload = rows; return this; }
  update(patch: Row) { this.action = "update"; this.payload = patch; return this; }
  delete() { this.action = "delete"; return this; }
  eq(field: string, value: unknown) { this.filters.push({ field, op: "==", value }); return this; }
  neq(field: string, value: unknown) { this.filters.push({ field, op: "!=", value }); return this; }
  in(field: string, value: unknown[]) { this.filters.push({ field, op: "in", value }); return this; }
  order(field: string, options: { ascending?: boolean } = {}) {
    this.sort.push({ field, ascending: options.ascending !== false });
    return this;
  }
  limit(count: number) { this.max = count; return this; }
  single() { this.mode = "single"; return this; }
  maybeSingle() { this.mode = "maybeSingle"; return this; }

  // Equality filters run in Firebase; the rest runs here, so no extra index is needed.
  private async read(): Promise<Row[]> {
    // A lookup by ID reads that one record directly.
    if (this.filters.length === 1 && this.filters[0].field === "id" && this.filters[0].op === "==") {
      const snap = await getDoc(doc(db, this.table, String(this.filters[0].value)));
      return snap.exists() ? [{ id: snap.id, ...snap.data() } as Row] : [];
    }
    const constraints: QueryConstraint[] = this.filters
      .filter((f) => f.op === "==")
      .map((f) => where(f.field, "==", f.value));
    const snapshot = await getDocs(query(collection(db, this.table), ...constraints));
    let rows = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as Row);
    for (const f of this.filters) {
      if (f.op === "!=") rows = rows.filter((r) => r[f.field] !== f.value);
      if (f.op === "in") rows = rows.filter((r) => (f.value as unknown[]).includes(r[f.field]));
    }
    for (const { field, ascending } of [...this.sort].reverse()) {
      rows.sort((a, b) => compare(a[field], b[field]) * (ascending ? 1 : -1));
    }
    return this.max === null ? rows : rows.slice(0, this.max);
  }

  private shape(rows: Row[]): Result<any> {
    if (this.mode === "many") return { data: rows, error: null };
    if (rows.length === 0 && this.mode === "single") return { data: null, error: new Error("No record found.") };
    return { data: rows[0] ?? null, error: null };
  }

  private async run(): Promise<Result<any>> {
    try {
      if (this.action === "select") return this.shape(await this.read());

      if (this.action === "insert") {
        const list = Array.isArray(this.payload) ? this.payload : [this.payload as Row];
        const rows = list.map((row) => withDefaults(this.table, row));
        for (const row of rows) await setDoc(doc(db, this.table, row.id), row);
        return this.shape(rows);
      }

      if (this.filters.length === 0) throw new Error("Refusing to change every record.");
      const idFilter = this.filters.length === 1 && this.filters[0].field === "id" && this.filters[0].op === "==";
      const ids = idFilter ? [String(this.filters[0].value)] : (await this.read()).map((r) => r.id);

      if (this.action === "delete") {
        for (const id of ids) await deleteDoc(doc(db, this.table, id));
        return { data: null, error: null };
      }

      const patch = { ...clean(this.payload as Row), updated_at: new Date().toISOString() };
      for (const id of ids) await updateDoc(doc(db, this.table, id), patch);
      return { data: null, error: null };
    } catch (error) {
      console.error(`Firebase ${this.action} on ${this.table} failed:`, error);
      return { data: null, error: toError(error) };
    }
  }

  then<A = Result<any>, B = never>(
    onfulfilled?: ((value: Result<any>) => A | PromiseLike<A>) | null,
    onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return this.run().then(onfulfilled, onrejected);
  }
}

export const fdb = { from: (table: (typeof FIRESTORE_TABLES)[number]) => new Builder(table) };

/** Calls back whenever one of the signed-in person's records in `table` changes. */
export const watchRows = (table: string, field: string, value: string, onChange: () => void) => {
  let first = true;
  return onSnapshot(
    query(collection(db, table), where(field, "==", value)),
    () => { if (first) first = false; else onChange(); },
    (error) => console.error(`Live updates for ${table} stopped:`, error),
  );
};

/**
 * Adds provider details (lab, doctor, nurse, pharmacy) to booking rows.
 * The public directories still live in Lovable Cloud, so they are read from there.
 */
export const attachDirectory = async (
  rows: Row[],
  options: { foreignKey: string; as: string; table: string; columns: string },
): Promise<any[]> => {
  const ids = [...new Set(rows.map((r) => r[options.foreignKey]).filter(Boolean))];
  if (ids.length === 0) return rows.map((r) => ({ ...r, [options.as]: null }));
  const { data, error } = await (supabase as any).from(options.table).select(options.columns).in("id", ids);
  if (error) console.error(`Could not load ${options.table} details:`, error);
  const byId = new Map<string, Row>((data ?? []).map((item: Row) => [item.id, item]));
  return rows.map((r) => ({ ...r, [options.as]: byId.get(r[options.foreignKey]) ?? null }));
};
