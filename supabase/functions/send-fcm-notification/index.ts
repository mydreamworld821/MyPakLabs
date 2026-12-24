import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "npm:zod@3";
import { authenticate, relatedUserIds } from "../_shared/caller.ts";
import { memberAlert } from "./content.ts";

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
    const firebaseServerKey = Deno.env.get("FIREBASE_SERVER_KEY");

    if (!firebaseServerKey) {
      console.error("FIREBASE_SERVER_KEY not configured");
      return new Response(
        JSON.stringify({ error: "FCM not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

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

    let tokens: string[] = [];

    if (payload.tokens && payload.tokens.length > 0) {
      // Raw device tokens are for staff only.
      if (!caller.isStaff) return json(403, { error: "Forbidden" });
      tokens = payload.tokens;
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

    // Determine notification priority and settings based on type
    const notifType = payload.data?.type || 'system';
    const isEmergency = notifType === 'emergency';
    const isChat = notifType === 'chat';
    
    // Use DATA-ONLY payload for client-side notification creation
    // This gives us full control over notification display
    const results = await Promise.allSettled(
      tokens.map(async (token) => {
        const fcmPayload: Record<string, any> = {
          to: token,
          // DATA-ONLY: Let client create notification locally
          data: {
            ...payload.data,
            type: notifType,
            title: payload.title,
            body: payload.body,
            timestamp: Date.now().toString(),
          },
          // High priority for immediate delivery
          priority: isEmergency ? "high" : "high",
          // Time to live - 0 for immediate, higher for less urgent
          time_to_live: isEmergency ? 0 : (isChat ? 300 : 3600),
          // Android specific
          android: {
            priority: isEmergency ? "high" : "high",
            ttl: isEmergency ? "0s" : (isChat ? "300s" : "3600s"),
            // For data-only messages, we don't include notification key
            // This forces the client to handle display
          },
          // iOS/APNs specific
          apns: {
            headers: {
              "apns-priority": isEmergency ? "10" : "10",
              "apns-push-type": "background",
            },
            payload: {
              aps: {
                "content-available": 1,
                // For data-only, we use content-available for background delivery
                // Client creates notification locally
              },
            },
          },
        };

        // For emergency, add notification payload for backup
        // In case client app is killed/not running
        if (isEmergency) {
          fcmPayload.notification = {
            title: payload.title,
            body: payload.body,
            icon: "/images/mypaklabs-logo.png",
            sound: "default",
            badge: "1",
          };
          fcmPayload.android.notification = {
            sound: "default",
            priority: "max",
            visibility: "public",
            channel_id: "emergency_nursing",
            default_vibrate_timings: true,
            default_sound: true,
          };
          fcmPayload.apns.payload.aps = {
            alert: {
              title: payload.title,
              body: payload.body,
            },
            sound: "default",
            badge: 1,
            "interruption-level": "critical",
          };
        }

        const response = await fetch("https://fcm.googleapis.com/fcm/send", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `key=${firebaseServerKey}`,
          },
          body: JSON.stringify(fcmPayload),
        });

        const result = await response.json();

        // Handle invalid tokens
        if (result.failure && result.results) {
          for (const res of result.results) {
            if (res.error === "NotRegistered" || res.error === "InvalidRegistration") {
              await supabase
                .from("fcm_tokens")
                .update({ is_active: false })
                .eq("token", token);
              console.log("Marked invalid token as inactive:", token.substring(0, 20) + "...");
            }
          }
        }

        return { token: token.substring(0, 20) + "...", result };
      })
    );

    const successCount = results.filter((r) => r.status === "fulfilled").length;
    console.log(`FCM notification sent: ${successCount}/${tokens.length} successful`);

    return new Response(
      JSON.stringify({
        success: true,
        sentCount: successCount,
        totalTokens: tokens.length,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: unknown) {
    console.error("Error sending FCM notification:", error);
    return new Response(
      JSON.stringify({ error: "Failed to send notification" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
