// Admin-only: lists every account that has signed in and changes a person's role.
// Roles are Firebase custom claims, which only the Firebase service account can write.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { importPKCS8, SignJWT } from "npm:jose@5";
import { z } from "npm:zod@3";
import { authenticate } from "../_shared/caller.ts";

const Body = z.union([
  z.object({ action: z.literal("list") }),
  z.object({
    action: z.literal("setRole"),
    uid: z.string().min(1).max(128),
    role: z.enum(["patient", "moderator", "admin"]),
  }),
]);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

type Account = { project_id: string; client_email: string; private_key: string };

const readAccount = (): Account | null => {
  try {
    const account = JSON.parse(Deno.env.get("FIREBASE_SERVICE_ACCOUNT") ?? "");
    return account?.project_id && account?.client_email && account?.private_key ? account : null;
  } catch {
    return null;
  }
};

async function googleToken(account: Account): Promise<string> {
  const key = await importPKCS8(account.private_key, "RS256");
  const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/identitytoolkit" })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(account.client_email)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(key);
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) throw new Error("Firebase refused the service account.");
  return data.access_token;
}

const claimsOf = (user: { customAttributes?: string }): Record<string, unknown> => {
  try { return JSON.parse(user.customAttributes || "{}") ?? {}; } catch { return {}; }
};
const toDate = (ms?: string) => (ms && Number(ms) ? new Date(Number(ms)).toISOString() : null);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const caller = await authenticate(req);
  if (!caller) return json({ error: "Please sign in again." }, 401);
  if (!caller.isAdmin) return json({ error: "Admins only." }, 403);

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Invalid request.", fields: parsed.error.flatten() }, 400);

  const account = readAccount();
  if (!account) return json({ configured: false, users: [] });

  try {
    const token = await googleToken(account);
    const base = `https://identitytoolkit.googleapis.com/v1/projects/${account.project_id}`;
    const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

    if (parsed.data.action === "list") {
      const users: unknown[] = [];
      let page = "";
      do {
        const response = await fetch(`${base}/accounts:batchGet?maxResults=1000${page ? `&nextPageToken=${encodeURIComponent(page)}` : ""}`, { headers });
        const data = await response.json();
        if (!response.ok) throw new Error(data?.error?.message ?? "Could not list accounts.");
        for (const user of data.users ?? []) {
          const claims = claimsOf(user);
          users.push({
            uid: user.localId,
            email: user.email ?? null,
            name: user.displayName ?? null,
            photo: user.photoUrl ?? null,
            disabled: user.disabled === true,
            created_at: toDate(user.createdAt),
            last_sign_in: toDate(user.lastLoginAt),
            role: claims.admin === true ? "admin" : claims.moderator === true ? "moderator" : "patient",
            also: ["doctor", "nurse", "pharmacy", "lab"].filter((name) => claims[name] === true),
          });
        }
        page = data.nextPageToken ?? "";
      } while (page && users.length < 20000);
      return json({ configured: true, users });
    }

    const { uid, role } = parsed.data;
    if (uid === caller.uid) return json({ error: "You cannot change your own role." }, 400);
    const lookup = await fetch(`${base}/accounts:lookup`, { method: "POST", headers, body: JSON.stringify({ localId: [uid] }) });
    const found = (await lookup.json())?.users?.[0];
    if (!lookup.ok || !found) return json({ error: "Account not found." }, 404);

    // Only the admin and moderator flags change; doctor, nurse and pharmacy claims stay as they are.
    const claims = claimsOf(found);
    delete claims.admin;
    delete claims.moderator;
    if (role !== "patient") claims[role] = true;
    const update = await fetch(`${base}/accounts:update`, {
      method: "POST",
      headers,
      body: JSON.stringify({ localId: uid, customAttributes: JSON.stringify(claims) }),
    });
    if (!update.ok) throw new Error((await update.json())?.error?.message ?? "Could not save the role.");
    return json({ configured: true, uid, role });
  } catch (error) {
    console.error("admin-users failed:", error instanceof Error ? error.message : error);
    return json({ error: "Firebase could not complete the request." }, 502);
  }
});
