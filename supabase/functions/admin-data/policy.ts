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
