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
import { notifyBooking, PUSH_TABLES } from "@/lib/bookingPush";
import { plainRow } from "@/lib/firestoreValues";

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
type Filter = { field: string; op: "==" | "!=" | "in" | ">" | ">=" | "<" | "<="; value: unknown };
type Result<T> = { data: T; error: Error | null; count?: number | null };
/** Where provider details (labs, doctors, nurses, pharmacies) are looked up. */
export type DirectoryReader = { from: (table: string) => any };
type Embed = { as: string; table: string; foreignKey: string; columns: string };

// Booking columns that point at a provider directory still kept in Lovable Cloud.
const DIRECTORY_KEYS: Record<string, string> = {
  lab_id: "labs",
  doctor_id: "doctors",
  nurse_id: "nurses",
  store_id: "medical_stores",
};

/** Finds provider details asked for inside a select, e.g. "*, labs:lab_id (name)" or "nurse:nurses(id)". */
export const parseEmbeds = (columns = ""): Embed[] => {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of columns) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) { parts.push(current); current = ""; } else current += ch;
  }
  parts.push(current);
  return parts.flatMap((part) => {
    const match = part.trim().match(/^(?:(\w+)\s*:\s*)?(\w+)(?:!\w+)?\s*\(([\s\S]*)\)$/);
    if (!match) return [];
    const [, alias, name, inner] = match;
    const table = DIRECTORY_KEYS[name] ?? name;
    const foreignKey = DIRECTORY_KEYS[name] ? name : Object.keys(DIRECTORY_KEYS).find((key) => DIRECTORY_KEYS[key] === name);
    return foreignKey ? [{ as: alias ?? name, table, foreignKey, columns: inner.replace(/\s+/g, " ").trim() }] : [];
  });
};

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
  private embeds: Embed[] = [];
  private countOnly = false;

  constructor(private table: string, private directory: DirectoryReader = supabase as any) {}

  select(columns?: string, options: { count?: string; head?: boolean } = {}) {
    this.embeds = parseEmbeds(columns);
    this.countOnly = options.head === true;
    return this;
  }
  gt(field: string, value: unknown) { this.filters.push({ field, op: ">", value }); return this; }
  gte(field: string, value: unknown) { this.filters.push({ field, op: ">=", value }); return this; }
  lt(field: string, value: unknown) { this.filters.push({ field, op: "<", value }); return this; }
  lte(field: string, value: unknown) { this.filters.push({ field, op: "<=", value }); return this; }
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
      return snap.exists() ? [plainRow({ id: snap.id, ...snap.data() } as Row)] : [];
    }
    const constraints: QueryConstraint[] = this.filters
      .filter((f) => f.op === "==")
      .map((f) => where(f.field, "==", f.value));
    const snapshot = await getDocs(query(collection(db, this.table), ...constraints));
    let rows = snapshot.docs.map((d) => plainRow({ id: d.id, ...d.data() } as Row));
    for (const f of this.filters) {
      if (f.op === "!=") rows = rows.filter((r) => r[f.field] !== f.value);
      if (f.op === "in") rows = rows.filter((r) => (f.value as unknown[]).includes(r[f.field]));
      if (f.op === ">") rows = rows.filter((r) => r[f.field] != null && r[f.field] > (f.value as any));
      if (f.op === ">=") rows = rows.filter((r) => r[f.field] != null && r[f.field] >= (f.value as any));
      if (f.op === "<") rows = rows.filter((r) => r[f.field] != null && r[f.field] < (f.value as any));
      if (f.op === "<=") rows = rows.filter((r) => r[f.field] != null && r[f.field] <= (f.value as any));
    }
    this.total = rows.length;
    for (const { field, ascending } of [...this.sort].reverse()) {
      rows.sort((a, b) => compare(a[field], b[field]) * (ascending ? 1 : -1));
    }
    return this.max === null ? rows : rows.slice(0, this.max);
  }

  private total = 0;

  private shape(rows: Row[]): Result<any> {
    if (this.countOnly) return { data: null, error: null, count: this.total };
    if (this.mode === "many") return { data: rows, error: null, count: this.total };
    if (rows.length === 0 && this.mode === "single") return { data: null, error: new Error("No record found.") };
    return { data: rows[0] ?? null, error: null };
  }

  private async run(): Promise<Result<any>> {
    try {
      if (this.action === "select") {
        let rows = await this.read();
        if (!this.countOnly) {
          for (const embed of this.embeds) rows = await attachDirectory(rows, embed, this.directory);
        }
        return this.shape(rows);
      }

      if (this.action === "insert") {
        const list = Array.isArray(this.payload) ? this.payload : [this.payload as Row];
        const rows = list.map((row) => withDefaults(this.table, row));
        for (const row of rows) await setDoc(doc(db, this.table, row.id), row);
        if (PUSH_TABLES.includes(this.table)) void notifyBooking(this.table, rows.map((row) => row.id), "created");
        return this.shape(rows);
      }

      if (this.filters.length === 0) throw new Error("Refusing to change every record.");
      const idFilter = this.filters.length === 1 && this.filters[0].field === "id" && this.filters[0].op === "==";
      const ids = idFilter ? [String(this.filters[0].value)] : (await this.read()).map((r) => r.id);

      if (this.action === "delete") {
        for (const id of ids) await deleteDoc(doc(db, this.table, id));
        return { data: null, error: null };
      }

      const patch: Row = { ...clean(this.payload as Row), updated_at: new Date().toISOString() };
      for (const id of ids) await updateDoc(doc(db, this.table, id), patch);
      // A cancelled doctor, nurse or home sample collection booking gives its time back to other patients.
      if (patch.status === "cancelled" && ["appointments", "nurse_bookings", "orders"].includes(this.table)) {
        const { releaseSlot } = await import("@/lib/bookingStore");
        for (const id of ids) await releaseSlot(this.table, id);
      }
      // Each booking has its own patient, so every changed booking is announced on its own.
      if (typeof patch.status === "string" && PUSH_TABLES.includes(this.table)) {
        for (const id of ids.slice(0, 10)) void notifyBooking(this.table, id, "updated");
      }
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

/** A Firebase table whose provider details come from the given reader (the staff panels use their own). */
export const firestoreTable = (table: string, directory: DirectoryReader) => new Builder(table, directory);

/** Calls back with each record added to `table` from now on (new bookings, new uploads). */
export const watchNewRows = (table: string, onAdded: (row: Row) => void) => {
  const since = new Date().toISOString();
  return onSnapshot(
    query(collection(db, table), where("created_at", ">", since)),
    (snapshot) => snapshot.docChanges().forEach((change) => {
      if (change.type === "added") onAdded(plainRow({ id: change.doc.id, ...change.doc.data() }));
    }),
    (error) => console.error(`Live updates for ${table} stopped:`, error),
  );
};

/** Calls back whenever anything in `table` changes; for staff screens that list a whole table. */
export const watchTable = (table: string, onChange: () => void) => {
  let first = true;
  return onSnapshot(
    collection(db, table),
    () => { if (first) first = false; else onChange(); },
    (error) => console.error(`Live updates for ${table} stopped:`, error),
  );
};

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
  reader: DirectoryReader = supabase as any,
): Promise<any[]> => {
  const ids = [...new Set(rows.map((r) => r[options.foreignKey]).filter(Boolean))];
  if (ids.length === 0) return rows.map((r) => ({ ...r, [options.as]: null }));
  const columns = /(^|,)\s*(\*|id)\s*(,|$)/.test(options.columns) ? options.columns : `id, ${options.columns}`;
  const { data, error } = await reader.from(options.table).select(columns).in("id", ids);
  if (error) console.error(`Could not load ${options.table} details:`, error);
  const byId = new Map<string, Row>((data ?? []).map((item: Row) => [item.id, item]));
  return rows.map((r) => ({ ...r, [options.as]: byId.get(r[options.foreignKey]) ?? null }));
};
