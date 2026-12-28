// Who may receive a promotional email. One person per email address, even when the same
// person is a doctor, a nurse and a customer at once, and nobody on the unsubscribe list.
export const ROLES = ["customer", "nurse", "doctor", "pharmacy", "lab"] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABEL: Record<Role, string> = {
  customer: "General Customers", nurse: "Nurses", doctor: "Doctors", pharmacy: "Pharmacies", lab: "Laboratory Partners",
};
export const ROLE_SINGLE: Record<Role, string> = {
  customer: "Customer", nurse: "Nurse", doctor: "Doctor", pharmacy: "Pharmacy", lab: "Laboratory Partner",
};

const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
export const validEmail = (value: unknown): value is string =>
  typeof value === "string" && value.length <= 254 && EMAIL.test(value);
export const cleanEmail = (value: unknown): string => String(value ?? "").trim().toLowerCase();

export type Account = { uid: string; email?: string | null; name?: string | null; disabled?: boolean; created_at?: string | null };
export type ProviderRow = {
  firebase_uid?: string | null; email?: string | null; name?: string | null; city?: string | null;
  status?: string | null; created_at?: string | null; lab_name?: string | null;
};
export type Why = "ok" | "no_email" | "invalid_email" | "unsubscribed" | "disabled";
export type Person = {
  key: string; uid: string | null; email: string; name: string; city: string; roles: Role[];
  status: string; registered_at: string | null; lab_name: string; eligible: boolean; why: Why;
};
export type AudienceInput = {
  accounts: Account[];
  doctors?: ProviderRow[]; nurses?: ProviderRow[]; pharmacies?: ProviderRow[]; labs?: ProviderRow[];
  /** City and name people saved on their own profile, by account id. */
  profiles?: Record<string, { city?: string; name?: string }>;
  /** Addresses that unsubscribed, bounced or were blocked by the admin. */
  suppressed?: Iterable<string>;
};

export function buildAudience(input: AudienceInput): Person[] {
  const suppressed = new Set([...(input.suppressed ?? [])].map(cleanEmail));
  const byUid = new Map(input.accounts.map((account) => [account.uid, account]));
  const people = new Map<string, Person>();
  const statuses = new Map<string, string[]>();

  const person = (uid: string | null, emailRaw: unknown, fallback: Partial<Person>): Person => {
    const account = uid ? byUid.get(uid) : undefined;
    // The address of the signed-in account wins; a provider row's own address is the fallback.
    const email = cleanEmail(account?.email || emailRaw);
    const key = email || `uid:${uid ?? Math.random()}`;
    let found = people.get(key);
    if (!found) {
      const profile = uid ? input.profiles?.[uid] : undefined;
      found = {
        key, uid: uid ?? null, email,
        name: (profile?.name || account?.name || fallback.name || "").trim(),
        city: (profile?.city || fallback.city || "").trim(),
        roles: [], status: account?.disabled ? "Disabled" : "Active",
        registered_at: account?.created_at ?? fallback.registered_at ?? null,
        lab_name: "", eligible: false, why: "ok",
      };
      people.set(key, found);
    }
    if (!found.uid && uid) found.uid = uid;
    if (!found.name && fallback.name) found.name = fallback.name.trim();
    if (!found.city && fallback.city) found.city = fallback.city.trim();
    return found;
  };

  const add = (rows: ProviderRow[] | undefined, role: Role) => {
    for (const row of rows ?? []) {
      const uid = row.firebase_uid || null;
      if (!uid && !row.email) continue;
      const found = person(uid, row.email, { name: row.name ?? "", city: row.city ?? "", registered_at: row.created_at ?? null });
      if (!found.roles.includes(role)) found.roles.push(role);
      if (role === "lab" && row.lab_name) found.lab_name = row.lab_name;
      if (row.status) statuses.set(found.key, [...(statuses.get(found.key) ?? []), row.status]);
    }
  };
  add(input.nurses, "nurse");
  add(input.doctors, "doctor");
  add(input.pharmacies, "pharmacy");
  add(input.labs, "lab");
  for (const account of input.accounts) {
    const found = person(account.uid, account.email, {});
    // A customer is an account with no provider role at all.
    if (!found.roles.length) found.roles.push("customer");
  }

  for (const found of people.values()) {
    const disabled = found.uid ? byUid.get(found.uid)?.disabled === true : false;
    const provider = statuses.get(found.key);
    if (disabled) found.status = "Disabled";
    else if (provider?.length) found.status = provider[0].charAt(0).toUpperCase() + provider[0].slice(1);
    found.why = !found.email ? "no_email" : !validEmail(found.email) ? "invalid_email"
      : disabled ? "disabled" : suppressed.has(found.email) ? "unsubscribed" : "ok";
    found.eligible = found.why === "ok";
  }
  return [...people.values()].sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email));
}

export type Selection = { roles: Role[]; /** When set, only these addresses out of the chosen categories. */ emails?: string[] | null };

/** The people a campaign really goes to: eligible, in a chosen category, each address once. */
export function selectRecipients(people: Person[], selection: Selection): Person[] {
  const roles = new Set(selection.roles);
  const picked = selection.emails ? new Set(selection.emails.map(cleanEmail)) : null;
  const seen = new Set<string>();
  return people.filter((found) => {
    if (!found.eligible || seen.has(found.email)) return false;
    if (!found.roles.some((role) => roles.has(role))) return false;
    if (picked && !picked.has(found.email)) return false;
    seen.add(found.email);
    return true;
  });
}

export function audienceCounts(people: Person[]) {
  const count = (test: (p: Person) => boolean) => people.filter(test).length;
  return {
    registered: people.length,
    eligible: count((p) => p.eligible),
    unsubscribed: count((p) => p.why === "unsubscribed"),
    invalid: count((p) => p.why === "no_email" || p.why === "invalid_email"),
    disabled: count((p) => p.why === "disabled"),
    byRole: Object.fromEntries(ROLES.map((role) => [role, {
      total: count((p) => p.roles.includes(role)),
      eligible: count((p) => p.eligible && p.roles.includes(role)),
    }])) as Record<Role, { total: number; eligible: number }>,
  };
}
