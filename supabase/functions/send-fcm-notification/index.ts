import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "npm:zod@3";
import { authenticate, relatedUserIds } from "../_shared/caller.ts";
import { appPath, memberAlert } from "./content.ts";
import { sendToTokens } from "../_shared/push.ts";

const PayloadSchema = z.object({
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(1000),
  data: z.record(z.string().max(60), z.string().max(500)).optional()
    .refine((value) => !value || Object.keys(value).length <= 25, "Too many data fields"),
  userIds: z.array(z.string().min(1).max(128)).max(2000).optional(),
  tokens: z.array(z.string().min(1).max(4096)).max(500).optional(),
  topic: z.string().max(200).optional(),
});

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface FCMNotificationPayload {
  title: string;
  body: string;
  data?: Record<string, string>;
  userIds?: string[];
  topic?: string;
  tokens?: string[];
}

Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const json = (status: number, payload: unknown) =>
      new Response(JSON.stringify(payload), {
        status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });

    // Only signed-in users may send push alerts.
    const caller = await authenticate(req);
    if (!caller) return json(401, { error: "Unauthorized" });

    const parsed = PayloadSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json(400, { error: parsed.error.flatten().fieldErrors });
    let payload = parsed.data;

    // Only staff choose the wording. Everyone else gets fixed text for the kind of alert.
    if (!caller.isStaff) {
      const alert = memberAlert(payload.data);
      if (!alert) return json(400, { error: "Unsupported alert type" });
      payload = { ...payload, ...alert };
    }

    // A tap may only open a page of this app, never another site.
    if (payload.data && "url" in payload.data) {
      const { url, ...rest } = payload.data;
      const path = appPath(url);
      payload = { ...payload, data: path ? { ...rest, url: path } : rest };
    }

    let tokens: string[] = [];

    if (payload.tokens && payload.tokens.length > 0) {
      // Raw device tokens are for staff only.
      if (!caller.isStaff) return json(403, { error: "Forbidden" });
      // Only devices that are still registered: a removed device is never alerted.
      const requested = [...new Set(payload.tokens)];
      for (let start = 0; start < requested.length; start += 40) {
        const { data: active, error } = await supabase
          .from("fcm_tokens")
          .select("token")
          .in("token", requested.slice(start, start + 40))
          .eq("is_active", true);
        if (error) {
          console.error("Error checking FCM tokens:", error);
          return json(500, { error: "Failed to check tokens" });
        }
        tokens.push(...(active ?? []).map((row) => row.token));
      }
    } else if (payload.userIds && payload.userIds.length > 0) {
      // Everyone else may only alert people they have a booking, chat or emergency request with.
      let userIds = [...new Set(payload.userIds)];
      if (!caller.isStaff) {
        const allowed = await relatedUserIds(supabase, caller.uid);
        userIds = userIds.filter((id) => allowed.has(id));
      }
      if (userIds.length === 0) return json(200, { success: true, message: "No allowed recipients", sentCount: 0 });

      const { data: tokenData, error } = await supabase
        .from("fcm_tokens")
        .select("token")
        .in("user_id", userIds)
        .eq("is_active", true);

      if (error) {
        console.error("Error fetching FCM tokens:", error);
        return json(500, { error: "Failed to fetch tokens" });
      }

      tokens = tokenData?.map((t) => t.token) || [];
    }

    if (tokens.length === 0) {
      console.log("No FCM tokens found for the request");
      return new Response(
        JSON.stringify({ success: true, message: "No tokens to send to", sentCount: 0 }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log(`Sending FCM notification to ${tokens.length} devices`);

    // Data-only alerts through the linked messaging connection; each device builds its own notification.
    const notifType = payload.data?.type || "system";
    const isEmergency = notifType === "emergency" || notifType === "emergency_request";
    const result = await sendToTokens(
      supabase,
      tokens,
      { title: payload.title, body: payload.body, data: { ...(payload.data ?? {}), type: notifType } },
      { ttlSeconds: isEmergency ? 600 : notifType === "chat" ? 300 : 3600 },
    );
    console.log(`FCM notification sent: ${result.sentCount}/${result.totalTokens} successful`);

    return json(200, { success: true, ...result });
  } catch (error: unknown) {
    console.error("Error sending FCM notification:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Failed to send notification" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
