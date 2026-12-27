// A doctor or nurse changes the public picture on their own record. The caller is identified only by
// their verified Firebase ID token; the record is the one whose account matches that token.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { authenticate } from "../_shared/caller.ts";
import { firebaseRecord } from "../_shared/firebase.ts";
import { ownsPicture } from "../_shared/ownedFiles.ts";

const kinds = {
  doctor: { table: "doctors", folder: "doctor-photos" },
  nurse: { table: "nurses", folder: "nurse-photos" },
} as const;
const kind = z.enum(["doctor", "nurse"]);
const Body = z.discriminatedUnion("action", [
  // A picture the person uploaded to their own folder.
  z.object({ action: z.literal("set"), kind, photo_url: z.string().min(1).max(1000) }).strict(),
  // No picture yet: start with the one on the person's My Profile page.
  z.object({ action: z.literal("default"), kind }).strict(),
]);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const caller = await authenticate(req);
  if (!caller) return json({ error: "Please sign in again." }, 401);

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Invalid request.", fields: parsed.error.flatten() }, 400);
  const input = parsed.data;
  const { table, folder } = kinds[input.kind];

  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: record } = await admin.from(table).select("id, status, photo_url")
      .eq("firebase_uid", caller.uid).maybeSingle();
    if (!record) return json({ error: "No profile found for this account." }, 404);
    if (record.status === "suspended") return json({ error: "Your profile is suspended." }, 403);

    let photo: string;
    if (input.action === "set") {
      if (!ownsPicture(caller.uid, folder, input.photo_url)) {
        return json({ error: "Please upload the picture again." }, 400);
      }
      photo = input.photo_url;
    } else {
      // A picture the person already chose is never replaced by the default.
      if (record.photo_url) return json({ photo_url: record.photo_url });
      const profile = await firebaseRecord(caller.token, "profiles", caller.uid);
      const avatar = profile?.avatar_url;
      if (typeof avatar !== "string" || !/^https:\/\/[^\s"'<>]+$/.test(avatar) || avatar.length > 1000) {
        return json({ photo_url: null });
      }
      photo = avatar;
    }

    const { error } = await admin.from(table).update({ photo_url: photo }).eq("id", record.id);
    if (error) return json({ error: error.message }, 400);
    return json({ photo_url: photo });
  } catch (error) {
    console.error("provider-photo failed:", error instanceof Error ? error.message : error);
    return json({ error: "The picture could not be saved." }, 500);
  }
});
