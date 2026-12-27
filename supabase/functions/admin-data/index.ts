// Staff data gateway: lets the admin and moderator panels reach Lovable Cloud data.
// The caller proves who they are with a Firebase ID token; only its signed admin or
// moderator claim opens the door, and policy.ts decides which data each may touch.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { authenticate, isUuid } from "../_shared/caller.ts";
import { firebaseRecord, offeredPrice } from "../_shared/firebase.ts";
import { checkQuery, checkRpc, scopedCalls, type Call } from "./policy.ts";

const Body = z.union([
  z.object({
    table: z.string().regex(/^[a-z_]{1,64}$/),
    calls: z.array(z.tuple([z.string().max(32), z.array(z.unknown()).max(4)])).min(1).max(40),
  }),
  z.object({
    rpc: z.string().regex(/^[a-z_]{1,64}$/),
    args: z.record(z.unknown()).default({}),
  }),
]);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const refuse = (message: string, status: number) => json({ data: null, count: null, error: { message } }, status);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return refuse("Method not allowed.", 405);

  const caller = await authenticate(req);
  if (!caller) return refuse("Please sign in again.", 401);
  if (!caller.isStaff) return refuse("Staff only.", 403);

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ data: null, count: null, error: { message: "Invalid request.", fields: parsed.error.flatten() } }, 400);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const pack = (result: { data: unknown; error: { message: string; code?: string; details?: string; hint?: string } | null; count?: number | null }) =>
    json({
      data: result.data ?? null,
      count: result.count ?? null,
      error: result.error
        ? { message: result.error.message, code: result.error.code, details: result.error.details, hint: result.error.hint }
        : null,
    });

  if ("rpc" in parsed.data) {
    const { rpc, args } = parsed.data;
    const denied = checkRpc(caller, rpc);
    if (denied) return refuse(denied, 403);

    // Scheduled nurse bookings live in Firebase: check the visit there, then credit it once.
    if (rpc === "add_nurse_earnings" && args.p_booking_type !== "emergency") {
      if (!isUuid(args.p_nurse_id) || !isUuid(args.p_booking_id)) return refuse("Invalid booking.", 400);
      const booking = await firebaseRecord(caller.token, "nurse_bookings", args.p_booking_id);
      // A visit is credited once the offer is accepted (and at the latest when it is completed).
      if (!booking || !["confirmed", "completed"].includes(String(booking.status)) || booking.nurse_id !== args.p_nurse_id) {
        return refuse("No accepted visit found for this nurse.", 409);
      }
      // The amount is the offer accepted for this visit, or the nurse's normal fee when there is none.
      return pack(await admin.rpc("add_nurse_visit_earnings", {
        p_nurse_id: args.p_nurse_id,
        p_booking_type: typeof args.p_booking_type === "string" ? args.p_booking_type.slice(0, 32) : "advance",
        p_booking_id: args.p_booking_id,
        p_patient_id: typeof booking.patient_id === "string" ? booking.patient_id : null,
        p_amount: offeredPrice(booking),
      }));
    }
    return pack(await admin.rpc(rpc, args));
  }

  const { table, calls } = parsed.data;
  const denied = checkQuery(caller, table, calls as Call[]);
  if (denied) return refuse(denied, 403);

  try {
    // deno-lint-ignore no-explicit-any
    let query: any = admin.from(table);
    // A moderator only ever gets public records: the filter is added here, not taken from the request.
    for (const [method, args] of scopedCalls(caller, table, calls as Call[])) query = query[method](...args);
    return pack(await query);
  } catch (error) {
    console.error("admin-data query failed:", error);
    return refuse("The request could not be completed.", 400);
  }
});
