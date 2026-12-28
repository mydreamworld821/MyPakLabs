// Lists every sign-in account from Firebase with the service account, for the admin's audience.
import { importPKCS8, SignJWT } from "npm:jose@5";
import type { Account } from "./audience.ts";

const FIREBASE_PROJECT_ID = "mypaklabs-4e035";

export async function listAccounts(): Promise<{ configured: boolean; accounts: Account[] }> {
  let account: { project_id: string; client_email: string; private_key: string } | null = null;
  try { account = JSON.parse(Deno.env.get("FIREBASE_SERVICE_ACCOUNT") ?? ""); } catch { account = null; }
  if (!account?.project_id || !account.client_email || !account.private_key) return { configured: false, accounts: [] };

  const signer = await importPKCS8(account.private_key, "RS256");
  const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/identitytoolkit" })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" }).setIssuer(account.client_email)
    .setAudience("https://oauth2.googleapis.com/token").setIssuedAt().setExpirationTime("5m").sign(signer);
  const granted = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  const token = (await granted.json())?.access_token;
  if (!granted.ok || !token) throw new Error("Firebase refused the service account.");

  const accounts: Account[] = [];
  let page = "";
  do {
    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/projects/${account.project_id}/accounts:batchGet?maxResults=1000${page ? `&nextPageToken=${encodeURIComponent(page)}` : ""}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    const data = await response.json();
    if (!response.ok) throw new Error(data?.error?.message ?? "Could not list accounts.");
    for (const user of data.users ?? []) {
      accounts.push({
        uid: user.localId, email: user.email ?? null, name: user.displayName ?? null, disabled: user.disabled === true,
        created_at: user.createdAt && Number(user.createdAt) ? new Date(Number(user.createdAt)).toISOString() : null,
      });
    }
    page = data.nextPageToken ?? "";
  } while (page && accounts.length < 50000);
  return { configured: true, accounts };
}

/** City and name from people's own profiles, read with the admin's token so Firebase rules apply. */
export async function profileDetails(token: string): Promise<Record<string, { city?: string; name?: string }>> {
  const out: Record<string, { city?: string; name?: string }> = {};
  try {
    let page = "";
    for (let round = 0; round < 100; round++) {
      const response = await fetch(
        `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/default/documents/profiles?pageSize=300&mask.fieldPaths=city&mask.fieldPaths=full_name${page ? `&pageToken=${encodeURIComponent(page)}` : ""}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      if (!response.ok) break;
      const data = await response.json();
      for (const doc of data.documents ?? []) {
        const id = String(doc.name ?? "").split("/").pop()!;
        out[id] = { city: doc.fields?.city?.stringValue, name: doc.fields?.full_name?.stringValue };
      }
      page = data.nextPageToken ?? "";
      if (!page) break;
    }
  } catch { /* city is optional */ }
  return out;
}
