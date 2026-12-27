// Who may do what through the staff data gateway. Kept free of runtime imports so it can be tested.

/** Profiles and bookings live in Firebase; the gateway never serves them. */
export const FIREBASE_TABLES = new Set([
  "profiles", "orders", "appointments", "nurse_bookings", "medicine_orders",
  "prescriptions", "emergency_nursing_requests", "nurse_offers",
]);

/** Everything the admin panel manages in Lovable Cloud. */
export const ADMIN_TABLES = new Set([
  "labs", "lab_tests", "tests", "health_packages", "package_tests",
  "doctors", "doctor_review_notes", "doctor_specializations", "doctor_practice_locations", "doctor_profile_videos",
  "hospitals", "hospital_doctors", "nurses", "nurse_hospitals", "medical_stores",
  "surgeries", "surgery_inquiries", "partners", "reviews", "review_replies",
  "health_posts", "health_post_comments", "cities", "provinces",
  "service_cards", "quick_access_services", "homepage_sections", "hero_settings",
  "page_layout_settings", "legal_pages", "app_versions",
  "wallets", "wallet_transactions", "wallet_settings",
  "nurse_wallets", "nurse_wallet_transactions", "nurse_commission_payments", "commission_settings",
  "user_roles", "user_notifications",
]);

/** Moderators only look up the directories their booking screens show. */
export const MODERATOR_TABLES = new Set([
  "labs", "lab_tests", "tests", "doctors", "doctor_specializations", "nurses", "medical_stores",
]);

/**
 * What a moderator may look up in each directory: only the listed details, and only records
 * that are already public. The gateway adds `rows` itself, so the request cannot widen it.
 */
type Scope = { columns: Set<string>; rows: Call[]; embeds?: Record<string, string> };
export const MODERATOR_SCOPE: Record<string, Scope> = {
  labs: { columns: new Set(["id", "name", "slug", "logo_url", "discount_percentage", "cities", "is_active"]), rows: [] },
  lab_tests: { columns: new Set(["id", "lab_id", "test_id", "price", "discounted_price", "is_available"]), rows: [] },
  tests: {
    columns: new Set(["id", "name", "slug", "category", "sample_type", "description", "turnaround_time", "is_active"]),
    rows: [["eq", ["is_active", true]]],
  },
  doctor_specializations: { columns: new Set(["id", "name", "slug", "icon_name", "icon_url"]), rows: [] },
  doctors: {
    columns: new Set(["id", "full_name", "photo_url", "qualification", "phone", "clinic_name", "city", "specialization_id"]),
    rows: [["eq", ["status", "approved"]]],
    embeds: { specialization_id: "doctor_specializations", doctor_specializations: "doctor_specializations" },
  },
  nurses: {
    columns: new Set(["id", "full_name", "photo_url", "qualification", "phone", "city", "per_visit_fee"]),
    rows: [["in", ["status", ["approved", "suspended"]]]],
  },
  medical_stores: {
    columns: new Set(["id", "name", "phone", "city", "area", "full_address", "logo_url"]),
    rows: [["eq", ["status", "approved"]]],
  },
};
const MODERATOR_FILTERS = new Set(["eq", "neq", "gt", "gte", "lt", "lte", "like", "ilike", "is", "in"]);

/** Splits "a, b:c (d, e), f" at the commas that are not inside brackets. */
const selectParts = (select: string): string[] | null => {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of select) {
    if (ch === "(") depth++;
    if (ch === ")" && --depth < 0) return null;
    if (ch === "," && depth === 0) { parts.push(current.trim()); current = ""; } else current += ch;
  }
  if (depth !== 0) return null;
  parts.push(current.trim());
  return parts;
};

/** True when a select asks only for details a moderator may see in this directory. */
const moderatorSelectAllowed = (table: string, select: string, depth = 0): boolean => {
  const scope = MODERATOR_SCOPE[table];
  const parts = selectParts(select);
  if (!scope || !parts || depth > 2) return false;
  return parts.every((part) => {
    if (/^[a-z_]+$/.test(part)) return scope.columns.has(part);
    const embed = part.match(/^(?:[a-z_]+\s*:\s*)?([a-z_]+)\s*\(([\s\S]*)\)$/);
    const target = embed && scope.embeds?.[embed[1]];
    // Only directories with no hidden records may be joined in.
    return !!target && MODERATOR_SCOPE[target]?.rows.length === 0 && moderatorSelectAllowed(target, embed[2], depth + 1);
  });
};

function checkModeratorQuery(table: string, calls: Call[]): string | null {
  const scope = MODERATOR_SCOPE[table];
  if (!scope) return "You don't have access to this data.";
  const [first, ...rest] = calls;
  if (first[0] !== "select" || typeof first[1][0] !== "string") return "Only an admin can change this.";
  if (!moderatorSelectAllowed(table, first[1][0])) return "You don't have access to these details.";
  for (const [method, args] of rest) {
    if (WRITES.has(method)) return "Only an admin can change this.";
    if (MODERATOR_FILTERS.has(method) || method === "order") {
      if (typeof args[0] !== "string" || !scope.columns.has(args[0])) return "You don't have access to these details.";
    } else if (!["limit", "range", "single", "maybeSingle"].includes(method)) {
      return `"${method}" is not supported.`;
    }
  }
  return null;
}

/** The query the gateway actually runs: a moderator's request gets the public-records filter added. */
export const scopedCalls = (role: Role, table: string, calls: Call[]): Call[] =>
  role.isAdmin || calls.length === 0 ? calls : [calls[0], ...(MODERATOR_SCOPE[table]?.rows ?? []), ...calls.slice(1)];

const FILTERS = new Set([
  "eq", "neq", "gt", "gte", "lt", "lte", "like", "ilike", "is", "in",
  "contains", "containedBy", "overlaps", "or", "not", "filter", "match", "textSearch",
]);
const SHAPING = new Set(["select", "order", "limit", "range", "single", "maybeSingle"]);
const WRITES = new Set(["insert", "update", "upsert", "delete"]);

const ADMIN_RPCS = new Set(["add_wallet_credits", "deduct_wallet_credits", "add_nurse_earnings"]);
const MODERATOR_RPCS = new Set(["add_nurse_earnings"]);

export type Role = { isAdmin: boolean; isModerator: boolean };
export type Call = [string, unknown[]];

/** Tables named inside a select such as "*, labs(name)" or "nurse:nurses(id)". */
export const embeddedTables = (select: string): string[] =>
  [...select.matchAll(/([A-Za-z_]+)\s*(?:![A-Za-z_]+)?\s*\(/g)]
    .map((match) => match[1])
    .filter((name) => !name.endsWith("_id"));

/** Returns why a request is refused, or null when it may run. */
export function checkQuery(role: Role, table: string, calls: Call[]): string | null {
  if (!role.isAdmin && !role.isModerator) return "Staff only.";
  if (FIREBASE_TABLES.has(table)) return "This data lives in Firebase.";
  const tables = role.isAdmin ? ADMIN_TABLES : MODERATOR_TABLES;
  if (!tables.has(table)) return "You don't have access to this data.";
  if (calls.length === 0) return "Empty request.";
  if (!role.isAdmin) return checkModeratorQuery(table, calls);

  let write: string | null = null;
  let filtered = false;
  for (const [method, args] of calls) {
    if (WRITES.has(method)) {
      if (write) return "Only one change per request.";
      write = method;
    } else if (FILTERS.has(method)) {
      filtered = true;
    } else if (!SHAPING.has(method)) {
      return `"${method}" is not supported.`;
    }
    if (method === "select" && typeof args[0] === "string") {
      const blocked = embeddedTables(args[0]).find((name) => !tables.has(name));
      if (blocked) return "You don't have access to this data.";
    }
  }
  if (write && !role.isAdmin) return "Only an admin can change this.";
  if ((write === "update" || write === "delete") && !filtered) return "Refusing to change every record.";
  return null;
}

export function checkRpc(role: Role, name: string): string | null {
  const allowed = role.isAdmin ? ADMIN_RPCS : role.isModerator ? MODERATOR_RPCS : new Set<string>();
  return allowed.has(name) ? null : "You don't have access to this action.";
}
