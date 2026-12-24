// Counts a doctor video view or an app download once per visitor per day.
// The counters themselves can only be changed by the backend.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { authenticate } from "../_shared/caller.ts";

const Body = z.object({
  kind: z.enum(["video_view", "app_download"]),
  id: z.string().uuid(),
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const hash = async (text: string) => {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const { kind, id } = parsed.data;

  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Only things the public can actually see are counted.
  const table = kind === "video_view" ? "doctor_profile_videos" : "app_versions";
  const { data: item } = await admin.from(table).select("id").eq("id", id).eq("is_active", true).maybeSingle();
  if (!item) return json({ counted: false }, 404);

  // A signed-in person counts as themselves; everyone else by a scrambled network address.
  const caller = await authenticate(req);
  const address = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  const visitor = caller ? `user:${caller.uid}` : `visitor:${await hash(`${serviceKey}:${address}`)}`;

  const { error: seen } = await admin.from("counted_events").insert({ kind, item_id: id, visitor });
  if (seen) {
    if (seen.code === "23505") return json({ counted: false });
    console.error("Could not record the count:", seen.message);
    return json({ error: "Could not record this." }, 500);
  }

  const { error } = kind === "video_view"
    ? await admin.rpc("increment_video_view", { video_uuid: id })
    : await admin.rpc("increment_download_count", { version_id: id });
  if (error) {
    console.error("Could not update the counter:", error.message);
    return json({ error: "Could not record this." }, 500);
  }
  return json({ counted: true });
});
