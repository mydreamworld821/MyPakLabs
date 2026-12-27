// Turns a signed-in person's GPS position into a Google Maps address, one lookup per button press.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { authenticate } from "../_shared/caller.ts";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/google_maps";
const Body = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).strict();

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const caller = await authenticate(req);
  if (!caller) return json({ error: "Please sign in again." }, 401);

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Invalid location.", fields: parsed.error.flatten() }, 400);

  const lovableKey = Deno.env.get("LOVABLE_API_KEY");
  const mapsKey = Deno.env.get("GOOGLE_MAPS_API_KEY");
  if (!lovableKey || !mapsKey) return json({ error: "Google Maps is not connected." }, 503);

  try {
    const { lat, lng } = parsed.data;
    const response = await fetch(`${GATEWAY_URL}/maps/api/geocode/json?latlng=${lat},${lng}&region=pk`, {
      headers: { Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": mapsKey },
    });
    if (!response.ok) {
      const details = await response.text();
      console.error(`Geocoding failed [${response.status}]: ${details}`);
      if (response.status === 403) {
        return json({ error: "Google Maps refused the address lookup. Check the Google Maps connection.", status: 403, details }, 403);
      }
      return json({ error: "Address lookup failed", status: response.status, details }, response.status);
    }
    const body = await response.json();
    if (body.status !== "OK" && body.status !== "ZERO_RESULTS") {
      console.error(`Geocoding answered ${body.status}: ${body.error_message ?? ""}`);
      return json({ error: "Address lookup failed", details: body.status }, 502);
    }
    const address = body.results?.[0]?.formatted_address;
    return json({ address: typeof address === "string" ? address.slice(0, 300) : null });
  } catch (error) {
    console.error("reverse-geocode failed:", error instanceof Error ? error.message : error);
    return json({ error: "Address lookup failed" }, 500);
  }
});
