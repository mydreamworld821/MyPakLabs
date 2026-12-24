// Delivers push alerts through the linked Firebase Cloud Messaging connection.
// Alerts are data-only: the app on each device builds the visible notification itself.
import { isStaleToken } from "./pushTokens.ts";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/firebase_messaging";

// deno-lint-ignore no-explicit-any
type Admin = any;

export interface PushAlert {
  title: string;
  body: string;
  data?: Record<string, string>;
}

export interface PushResult {
  sentCount: number;
  totalTokens: number;
  /** Status and reply of the first delivery the messaging service refused, when any. */
  firstFailure?: { status: number; details: string };
}

const gatewayHeaders = () => {
  const lovableKey = Deno.env.get("LOVABLE_API_KEY");
  if (!lovableKey) throw new Error("LOVABLE_API_KEY is not configured");
  const connectionKey = Deno.env.get("FIREBASE_MESSAGING_API_KEY");
  if (!connectionKey) throw new Error("FIREBASE_MESSAGING_API_KEY is not configured");
  return {
    Authorization: `Bearer ${lovableKey}`,
    "X-Connection-Api-Key": connectionKey,
    "Content-Type": "application/json",
  };
};

/** Sends one alert to each device; devices that no longer exist are forgotten. */
export async function sendToTokens(
  admin: Admin,
  tokens: string[],
  alert: PushAlert,
  options: { ttlSeconds?: number } = {},
): Promise<PushResult> {
  const unique = [...new Set(tokens)];
  if (unique.length === 0) return { sentCount: 0, totalTokens: 0 };
  const headers = gatewayHeaders();
  const ttl = Math.max(0, Math.floor(options.ttlSeconds ?? 3600));
  const data = {
    ...(alert.data ?? {}),
    type: alert.data?.type ?? "system",
    title: alert.title,
    body: alert.body,
    timestamp: Date.now().toString(),
  };
  let firstFailure: PushResult["firstFailure"];
  const stale: string[] = [];

  const outcomes = await Promise.all(unique.map(async (token) => {
    try {
      const response = await fetch(`${GATEWAY_URL}/v1/projects/_/messages:send`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          message: {
            token,
            data,
            android: { priority: "HIGH", ttl: `${ttl}s` },
            webpush: { headers: { Urgency: "high", TTL: String(ttl) } },
            apns: {
              headers: { "apns-priority": "5", "apns-push-type": "background" },
              payload: { aps: { "content-available": 1 } },
            },
          },
        }),
      });
      if (response.ok) {
        await response.body?.cancel();
        return true;
      }
      const details = await response.text();
      if (isStaleToken(response.status, details)) stale.push(token);
      else console.error(`Push delivery failed [${response.status}]: ${details}`);
      firstFailure ??= { status: response.status, details: details.slice(0, 500) };
      return false;
    } catch (error) {
      console.error("Push delivery failed:", error);
      return false;
    }
  }));

  if (stale.length) await admin.from("fcm_tokens").delete().in("token", stale);
  return { sentCount: outcomes.filter(Boolean).length, totalTokens: unique.length, firstFailure };
}

/** Sends one alert to every device these accounts registered. */
export async function sendToUsers(
  admin: Admin,
  userIds: string[],
  alert: PushAlert,
  options: { ttlSeconds?: number } = {},
): Promise<PushResult> {
  const ids = [...new Set(userIds.filter(Boolean))];
  if (ids.length === 0) return { sentCount: 0, totalTokens: 0 };
  const { data, error } = await admin.from("fcm_tokens").select("token").in("user_id", ids).eq("is_active", true);
  if (error) throw new Error(`Reading devices failed: ${error.message}`);
  return sendToTokens(admin, (data ?? []).map((row: { token: string }) => row.token), alert, options);
}
