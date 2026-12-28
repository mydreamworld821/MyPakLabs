// The private links inside a promotional email: counts an open or a click, and lets the
// person unsubscribe or subscribe again. The link's token identifies one email to one person;
// where a click leads is read from the saved campaign, never from the link itself.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { authenticate } from "../_shared/caller.ts";
import { unsubscribe } from "../_shared/marketing/mail.ts";
import { safeUrl, SITE } from "../_shared/marketing/render.ts";

const GIF = Uint8Array.from(atob("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"), (c) => c.charCodeAt(0));
const Token = z.string().uuid();
const Body = z.object({ action: z.enum(["status", "unsubscribe", "subscribe", "seen"]), token: Token.optional() });
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const masked = (email: string) => email.replace(/^(.{1,2})[^@]*(@.*)$/, "$1•••$2");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const url = new URL(req.url);
  const linkToken = Token.safeParse(url.searchParams.get("t"));
  const kind = url.searchParams.get("k") ?? "";

  try {
    if (req.method === "GET") {
      if (!linkToken.success || !["open", "click", "banner"].includes(kind)) {
        return new Response(null, { status: 302, headers: { ...corsHeaders, Location: SITE } });
      }
      const { data } = await db.rpc("marketing_track", { p_token: linkToken.data, p_kind: kind });
      if (kind === "open") {
        return new Response(GIF, { headers: { ...corsHeaders, "Content-Type": "image/gif", "Cache-Control": "no-store, max-age=0" } });
      }
      return new Response(null, { status: 302, headers: { ...corsHeaders, Location: safeUrl(data, SITE), "Cache-Control": "no-store" } });
    }
    if (req.method !== "POST") return json({ error: "Not allowed." }, 405);

    const find = async (token: string) =>
      (await db.from("marketing_recipients").select("id, email, uid, campaign_id, marketing_campaigns(name)").eq("token", token).maybeSingle()).data;

    // The "Unsubscribe" button mail apps show next to the sender posts here in one click.
    if (linkToken.success && kind === "unsub") {
      const row = await find(linkToken.data);
      if (row) {
        await unsubscribe(db, row.email, "unsubscribed", row.campaign_id, row.uid);
        await db.from("marketing_recipients").update({ unsubscribed_at: new Date().toISOString() }).eq("id", row.id);
      }
      return json({ ok: true });
    }

    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid request." }, 400);
    const { action, token } = parsed.data;

    // A signed-in person's verified address is remembered, so the admin can reach customers too.
    if (action === "seen") {
      const caller = await authenticate(req);
      if (!caller?.email) return json({ ok: false });
      await db.from("marketing_contacts").upsert(
        { uid: caller.uid, email: caller.email, last_seen_at: new Date().toISOString() }, { onConflict: "uid" });
      return json({ ok: true });
    }

    // Either the private link from an email, or the signed-in person's own verified address.
    let email = "", uid: string | null = null, campaignId: string | null = null, recipientId: string | null = null, campaign = "";
    if (token) {
      const row = await find(token);
      if (!row) return json({ error: "This link is no longer valid." }, 404);
      email = row.email; uid = row.uid; campaignId = row.campaign_id; recipientId = row.id; campaign = row.marketing_campaigns?.name ?? "";
    } else {
      const caller = await authenticate(req);
      if (!caller?.email) return json({ error: "Please sign in to manage your email preferences." }, 401);
      email = caller.email; uid = caller.uid;
    }

    if (action === "unsubscribe") {
      await unsubscribe(db, email, "unsubscribed", campaignId, uid);
      if (recipientId) await db.from("marketing_recipients").update({ unsubscribed_at: new Date().toISOString() }).eq("id", recipientId);
    } else if (action === "subscribe") {
      // A person can undo their own choice; an address that bounced stays blocked.
      await db.from("marketing_unsubscribes").update({ status: "subscribed", updated_at: new Date().toISOString() })
        .eq("email", email).in("reason", ["unsubscribed", "admin"]);
    }
    const { data: entry } = await db.from("marketing_unsubscribes").select("status").eq("email", email).maybeSingle();
    return json({ email: masked(email), subscribed: entry?.status !== "unsubscribed", campaign });
  } catch (error) {
    console.error("marketing-link failed:", error instanceof Error ? error.message : error);
    return req.method === "GET"
      ? new Response(null, { status: 302, headers: { ...corsHeaders, Location: SITE } })
      : json({ error: "The request could not be completed. Please try again." }, 500);
  }
});
