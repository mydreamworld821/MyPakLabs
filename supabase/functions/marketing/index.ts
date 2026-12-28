// Promotional email campaigns for the admin: audience, drafts, test emails, sending now or
// at a scheduled time, results and the unsubscribe list. Admins only; who receives an email
// is always worked out here from the saved accounts, never taken from the request.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { authenticate } from "../_shared/caller.ts";
import { listAccounts, profileDetails } from "../_shared/marketing/accounts.ts";
import {
  audienceCounts, buildAudience, cleanEmail, ROLES, selectRecipients, validEmail, type Person, type ProviderRow, type Role,
} from "../_shared/marketing/audience.ts";
import {
  cancelScheduled, deliveryState, message, pause, sendMany, sendOne, suppressedEmails, unsubscribe,
  type CampaignRow, type RecipientRow, type SendResult,
} from "../_shared/marketing/mail.ts";
import { renderCampaign, safeUrl, sanitizeRich, SENDER_EMAIL, SITE } from "../_shared/marketing/render.ts";

// deno-lint-ignore no-explicit-any
type Db = any;
const text = (max: number) => z.string().max(max).default("");
const Design = z.object({
  banner_url: text(1000), banner_alt: text(200), banner_width: z.number().int().min(25).max(100).default(100),
  heading: text(200), subheading: text(300), body_html: text(30000), extra_html: text(30000),
  offer_heading: text(200), discount: text(10), offer_description: text(1000), offer_expiry: text(100),
  feature_heading: text(200), feature_description: text(2000),
  cta_text: text(60), signoff: text(120), footer: text(500),
  button_color: text(9), button_shape: z.enum(["rounded", "pill", "square"]).default("rounded"),
});
const Audience = z.object({
  mode: z.enum(["all", "roles"]).default("roles"),
  roles: z.array(z.enum(ROLES)).max(5).default([]),
  emails: z.array(z.string().max(254)).max(20000).nullable().default(null),
});
const Campaign = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(150),
  description: text(1000), type: text(60), template: z.string().max(40).nullable().default(null),
  subject: text(150), preview_text: text(200), sender_name: text(60), reply_to: text(254),
  audience: Audience.default({}), design: Design.default({}),
  link: z.object({ name: text(120), url: text(1000) }).default({}),
});
const Id = z.string().uuid();
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("overview") }),
  z.object({ action: z.literal("audience") }),
  z.object({ action: z.literal("save"), campaign: Campaign }),
  z.object({ action: z.literal("remove"), id: Id }),
  z.object({ action: z.literal("test"), campaign: Campaign, to: z.string().max(254) }),
  z.object({ action: z.literal("launch"), id: Id, scheduled_at: z.string().datetime({ offset: true }).nullable().default(null) }),
  z.object({ action: z.literal("process"), id: Id }),
  z.object({ action: z.literal("retryFailed"), id: Id }),
  z.object({ action: z.literal("cancel"), id: Id }),
  z.object({ action: z.literal("detail"), id: Id }),
  z.object({ action: z.literal("sync"), id: Id, after: Id.nullable().default(null) }),
  z.object({ action: z.literal("unsubscribes") }),
  z.object({ action: z.literal("setSubscription"), email: z.string().max(254), subscribed: z.boolean() }),
  z.object({
    action: z.literal("saveSettings"),
    settings: z.object({
      sender_name: z.string().trim().min(1).max(60), reply_to: z.string().max(254), footer: text(500),
      default_banner: z.string().max(1000).nullable().default(null), button_color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
      website_link: z.string().max(500), app_link: z.string().max(500),
    }),
  }),
]);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const fail = (error: { message?: string } | null) => { if (error) throw new Error(error.message ?? "Database error"); };

async function every<T>(read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message?: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < 100000; from += 1000) {
    const { data, error } = await read(from, from + 999);
    fail(error);
    out.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  return out;
}

async function loadAudience(db: Db, token: string): Promise<{ people: Person[]; accountsLoaded: boolean }> {
  const provider = (table: string, columns: string) =>
    every<Record<string, string | null>>((from, to) => db.from(table).select(columns).order("id").range(from, to));
  const [listed, contacts, profiles, doctors, nurses, stores, labs, suppressed] = await Promise.all([
    listAccounts(),
    every<{ uid: string; email: string; created_at: string }>((from, to) =>
      db.from("marketing_contacts").select("uid, email, created_at").order("uid").range(from, to)),
    profileDetails(token),
    provider("doctors", "id, firebase_uid, email, full_name, city, status, created_at"),
    provider("nurses", "id, firebase_uid, email, full_name, city, status, created_at"),
    provider("medical_stores", "id, firebase_uid, email, owner_name, name, city, status, created_at"),
    every<Record<string, string | null>>((from, to) =>
      db.from("lab_partner_applications").select("id, firebase_uid, email, applicant_name, lab_name, city, status, created_at")
        .eq("status", "approved").order("id").range(from, to)),
    suppressedEmails(db),
  ]);
  const rows = (items: Record<string, string | null>[], name: (row: Record<string, string | null>) => string | null): ProviderRow[] =>
    items.map((row) => ({
      firebase_uid: row.firebase_uid, email: row.email, name: name(row), city: row.city, status: row.status,
      created_at: row.created_at, lab_name: row.lab_name ?? null,
    }));
  // The full account list comes from Firebase when its key is set; otherwise from the addresses
  // people verified when they signed in.
  const known = new Set(listed.accounts.map((account) => account.uid));
  const accounts = [...listed.accounts, ...contacts.filter((contact) => !known.has(contact.uid))];
  const people = buildAudience({
    accounts, profiles, suppressed,
    doctors: rows(doctors, (row) => row.full_name), nurses: rows(nurses, (row) => row.full_name),
    pharmacies: rows(stores, (row) => row.owner_name || row.name), labs: rows(labs, (row) => row.applicant_name),
  });
  return { people, accountsLoaded: listed.configured };
}

const settingsOf = async (db: Db) => (await db.from("marketing_settings").select("*").eq("id", true).maybeSingle()).data ?? {};
const campaignOf = async (db: Db, id: string): Promise<CampaignRow | null> =>
  (await db.from("marketing_campaigns").select("*").eq("id", id).maybeSingle()).data;
const rolesOf = (audience: { mode?: string; roles?: Role[] }): Role[] =>
  audience?.mode === "all" ? [...ROLES] : (audience?.roles ?? []).filter((role) => ROLES.includes(role));
const remaining = async (db: Db, id: string, statuses: string[]) =>
  (await db.from("marketing_recipients").select("id", { count: "exact", head: true }).eq("campaign_id", id).in("status", statuses)).count ?? 0;

function cleanCampaign(input: z.infer<typeof Campaign>) {
  const url = input.link.url.trim();
  return {
    name: input.name, description: input.description, type: input.type || "General Promotion", template: input.template,
    subject: input.subject.replace(/[\r\n]+/g, " ").trim(), preview_text: input.preview_text.trim(),
    sender_name: input.sender_name.trim(), reply_to: validEmail(cleanEmail(input.reply_to)) ? cleanEmail(input.reply_to) : "",
    audience: { ...input.audience, emails: input.audience.emails ? [...new Set(input.audience.emails.map(cleanEmail).filter(validEmail))] : null },
    design: {
      ...input.design, body_html: sanitizeRich(input.design.body_html), extra_html: sanitizeRich(input.design.extra_html),
      banner_url: input.design.banner_url ? safeUrl(input.design.banner_url, "") : "",
    },
    link: { name: input.link.name.trim(), url: url ? safeUrl(url, "") : "" },
  };
}

/** Sends the next waiting emails of a campaign. Safe to call again and again until nothing is left. */
async function processCampaign(db: Db, id: string) {
  const campaign = await campaignOf(db, id);
  if (!campaign) return { error: "Campaign not found.", status: 404 };
  if (campaign.status !== "sending") return { done: true, remaining: 0, sent: 0, failed: 0, status: campaign.status };

  // An email claimed long ago by a run that died is not sent again by itself; the admin retries it.
  await db.from("marketing_recipients")
    .update({ status: "failed", error: "Sending was interrupted. Press Retry failed." })
    .eq("campaign_id", id).eq("status", "sending").lt("claimed_at", new Date(Date.now() - 10 * 60 * 1000).toISOString());

  const [settings, suppressed] = await Promise.all([settingsOf(db), suppressedEmails(db)]);
  const scheduledAt = campaign.scheduled_at && new Date(campaign.scheduled_at).getTime() > Date.now() + 60_000
    ? new Date(campaign.scheduled_at).toISOString() : null;
  const { data: next, error: nextError } = await db.from("marketing_recipients").select("id")
    .eq("campaign_id", id).eq("status", "pending").order("id").limit(scheduledAt ? 40 : 200);
  fail(nextError);
  const claim = await db.from("marketing_recipients")
    .update({ status: "sending", claimed_at: new Date().toISOString() })
    .in("id", (next ?? []).map((row: { id: string }) => row.id)).eq("status", "pending").select("*");
  fail(claim.error);
  const claimed: RecipientRow[] = claim.data ?? [];

  let sent = 0, failed = 0, note = "";
  const release = (rows: RecipientRow[]) => rows.length
    ? db.from("marketing_recipients").update({ status: "pending", claimed_at: null }).in("id", rows.map((row) => row.id)).eq("status", "sending")
    : Promise.resolve();
  const record = async (row: RecipientRow, result: SendResult) => {
    if (result.ok) {
      sent++;
      await db.from("marketing_recipients").update({
        status: "sent", provider_message_id: result.id, sent_at: new Date().toISOString(), error: null,
        attempts: (row.attempts ?? 0) + 1, delivery: scheduledAt ? "scheduled" : null,
      }).eq("id", row.id);
    } else {
      failed++;
      await db.from("marketing_recipients").update({ status: "failed", error: result.error, attempts: (row.attempts ?? 0) + 1 }).eq("id", row.id);
    }
  };

  const allowed: RecipientRow[] = [];
  for (const row of claimed) {
    if (suppressed.has(row.email)) {
      await db.from("marketing_recipients").update({ status: "cancelled", error: "Unsubscribed" }).eq("id", row.id);
    } else allowed.push(row);
  }

  const single = async (rows: RecipientRow[]) => {
    for (let index = 0; index < rows.length; index++) {
      const row = rows[index];
      const body = { ...message(campaign, settings, row), ...(scheduledAt ? { scheduled_at: scheduledAt } : {}) };
      const result = await sendOne(body, `mkt:${row.id}:${(row.attempts ?? 0) + 1}`);
      if (!result.ok && result.busy) {
        note = result.error;
        await release(rows.slice(index));
        return false;
      }
      await record(row, result);
      await pause(550);
    }
    return true;
  };

  if (scheduledAt) await single(allowed);
  else {
    for (let start = 0; start < allowed.length; start += 50) {
      const chunk = allowed.slice(start, start + 50);
      const results = await sendMany(chunk.map((row) => message(campaign, settings, row)), `mkt:${chunk[0].id}:${(chunk[0].attempts ?? 0) + 1}:${chunk.length}`);
      if (Array.isArray(results)) {
        for (let index = 0; index < chunk.length; index++) await record(chunk[index], results[index]);
      } else if (!results.ok && results.busy) {
        note = results.error;
        await release(allowed.slice(start));
        break;
      } else if (!(await single(chunk))) {
        // The mail service refused the group as a whole, so each one was tried on its own.
        await release(allowed.slice(start + 50));
        break;
      }
      await pause(600);
    }
  }

  const left = await remaining(db, id, ["pending", "sending"]);
  if (left === 0) {
    await db.from("marketing_campaigns").update({
      status: scheduledAt ? "scheduled" : "sent", sent_at: scheduledAt ?? new Date().toISOString(), updated_at: new Date().toISOString(),
    }).eq("id", id).eq("status", "sending");
  }
  return { done: left === 0, remaining: left, sent, failed, note };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const caller = await authenticate(req);
  if (!caller) return json({ error: "Please sign in again." }, 401);
  if (!caller.isAdmin) return json({ error: "Admins only." }, 403);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Please check the campaign details.", fields: parsed.error.flatten() }, 400);
  const input = parsed.data;
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const now = () => new Date().toISOString();

  try {
    if (input.action === "overview") {
      // A scheduled campaign whose time has passed has been sent by the mail service.
      await db.from("marketing_campaigns").update({ status: "sent", updated_at: now() }).eq("status", "scheduled").lte("scheduled_at", now());
      const [campaigns, stats, settings, unsubscribed] = await Promise.all([
        db.from("marketing_campaigns").select("*").order("created_at", { ascending: false }).order("id").limit(500),
        db.rpc("marketing_campaign_stats"),
        settingsOf(db),
        db.from("marketing_unsubscribes").select("email", { count: "exact", head: true }).eq("status", "unsubscribed"),
      ]);
      fail(campaigns.error); fail(stats.error);
      return json({ campaigns: campaigns.data ?? [], stats: stats.data ?? [], settings, unsubscribed: unsubscribed.count ?? 0, sender_email: SENDER_EMAIL });
    }

    if (input.action === "audience") {
      const { people, accountsLoaded } = await loadAudience(db, caller.token);
      return json({ people, counts: audienceCounts(people), accountsLoaded });
    }

    if (input.action === "save") {
      const values = { ...cleanCampaign(input.campaign), updated_at: now() };
      if (input.campaign.id) {
        const saved = await db.from("marketing_campaigns").update(values).eq("id", input.campaign.id).eq("status", "draft").select("*").maybeSingle();
        fail(saved.error);
        if (!saved.data) return json({ error: "Only a draft can be changed. Duplicate the campaign to edit a copy." }, 409);
        return json({ campaign: saved.data });
      }
      const saved = await db.from("marketing_campaigns").insert({ ...values, created_by: caller.email ?? caller.uid }).select("*").single();
      fail(saved.error);
      return json({ campaign: saved.data });
    }

    if (input.action === "remove") {
      const removed = await db.from("marketing_campaigns").delete().eq("id", input.id).in("status", ["draft", "cancelled"]).select("id");
      fail(removed.error);
      if (!removed.data?.length) return json({ error: "Only a draft or a cancelled campaign can be deleted." }, 409);
      return json({ ok: true });
    }

    if (input.action === "test") {
      const to = cleanEmail(input.to);
      if (!validEmail(to)) return json({ error: "Enter a valid email address for the test." }, 400);
      const campaign = cleanCampaign(input.campaign);
      const settings = await settingsOf(db);
      const target = campaign.link.url || SITE;
      const mail = renderCampaign(campaign, {
        name: "Ahmed Khan", email: to, city: "Islamabad", roles: [rolesOf(campaign.audience)[0] ?? "customer"],
        registered_at: now(), lab_name: "City Diagnostic Laboratory",
      }, { cta: target, banner: target, unsubscribe: `${SITE}/email-preferences` }, settings);
      const replyTo = [campaign.reply_to, settings.reply_to, SENDER_EMAIL].map(cleanEmail).find(validEmail);
      const sender = String(campaign.sender_name || settings.sender_name || "MyPakLabs").replace(/[<>"\r\n]/g, "").slice(0, 60);
      const result = await sendOne({
        from: `${sender} <${SENDER_EMAIL}>`, to: [to], reply_to: replyTo, subject: `[TEST] ${mail.subject}`.slice(0, 160), html: mail.html, text: mail.text,
      });
      if (!result.ok) return json({ error: `The mail service refused the test email: ${result.error}` }, 502);
      return json({ ok: true, to });
    }

    if (input.action === "launch") {
      const campaign = await campaignOf(db, input.id);
      if (!campaign) return json({ error: "Campaign not found." }, 404);
      if (campaign.status !== "draft") return json({ error: "This campaign was already sent or scheduled." }, 409);
      const roles = rolesOf(campaign.audience);
      const design = campaign.design ?? {};
      if (!campaign.subject) return json({ error: "Add an email subject first." }, 400);
      if (!design.heading && !design.body_html) return json({ error: "Add a heading or a message first." }, 400);
      if (!roles.length) return json({ error: "Choose who should receive this campaign first." }, 400);
      if (design.cta_text && !campaign.link?.url) return json({ error: "Choose where the button should lead." }, 400);
      let scheduledAt: string | null = null;
      if (input.scheduled_at) {
        const when = new Date(input.scheduled_at).getTime();
        if (when < Date.now() + 5 * 60_000) return json({ error: "Choose a time at least 5 minutes from now." }, 400);
        if (when > Date.now() + 30 * 24 * 60 * 60_000) return json({ error: "A campaign can be scheduled at most 30 days ahead." }, 400);
        scheduledAt = new Date(when).toISOString();
      }

      const { people } = await loadAudience(db, caller.token);
      const recipients = selectRecipients(people, { roles, emails: campaign.audience?.emails ?? null });
      if (!recipients.length) return json({ error: "Nobody in this audience can receive promotional emails." }, 400);

      const claimed = await db.from("marketing_campaigns")
        .update({ status: "sending", scheduled_at: scheduledAt, updated_at: now() }).eq("id", input.id).eq("status", "draft").select("id");
      fail(claimed.error);
      if (!claimed.data?.length) return json({ error: "This campaign was already sent or scheduled." }, 409);
      for (let start = 0; start < recipients.length; start += 500) {
        const { error } = await db.from("marketing_recipients").upsert(
          recipients.slice(start, start + 500).map((person) => ({
            campaign_id: input.id, uid: person.uid, email: person.email, name: person.name, city: person.city,
            role: person.roles.find((role) => roles.includes(role)) ?? person.roles[0], lab_name: person.lab_name,
            registered_at: person.registered_at,
          })), { onConflict: "campaign_id,email", ignoreDuplicates: true });
        fail(error);
      }
      return json({ ok: true, recipients: recipients.length, scheduled_at: scheduledAt });
    }

    if (input.action === "process") {
      const result = await processCampaign(db, input.id);
      return "error" in result ? json({ error: result.error }, 404) : json(result);
    }

    if (input.action === "retryFailed") {
      const campaign = await campaignOf(db, input.id);
      if (!campaign || !["sent", "sending"].includes(campaign.status)) return json({ error: "Only a sent campaign can be retried." }, 409);
      await db.from("marketing_recipients").update({ status: "pending", error: null }).eq("campaign_id", input.id).eq("status", "failed");
      await db.from("marketing_campaigns").update({ status: "sending", scheduled_at: null, updated_at: now() }).eq("id", input.id);
      return json({ ok: true, remaining: await remaining(db, input.id, ["pending"]) });
    }

    if (input.action === "cancel") {
      const campaign = await campaignOf(db, input.id);
      if (!campaign) return json({ error: "Campaign not found." }, 404);
      if (!["scheduled", "sending"].includes(campaign.status)) return json({ error: "Only a scheduled campaign can be cancelled." }, 409);
      const future = campaign.scheduled_at && new Date(campaign.scheduled_at).getTime() > Date.now() + 60_000;
      await db.from("marketing_recipients").update({ status: "cancelled", error: "Campaign cancelled" }).eq("campaign_id", input.id).eq("status", "pending");
      let stopped = 0, kept = 0;
      if (future) {
        const { data: waiting } = await db.from("marketing_recipients").select("id, provider_message_id")
          .eq("campaign_id", input.id).eq("status", "sent").is("error", null).order("id").limit(40);
        for (const row of waiting ?? []) {
          const ok = row.provider_message_id ? await cancelScheduled(row.provider_message_id) : false;
          if (ok) stopped++; else kept++;
          await db.from("marketing_recipients").update(ok
            ? { status: "cancelled", error: "Campaign cancelled", delivery: null }
            : { error: "Could not be stopped; it will still be sent." }).eq("id", row.id);
          await pause(350);
        }
      }
      const left = future
        ? (await db.from("marketing_recipients").select("id", { count: "exact", head: true }).eq("campaign_id", input.id).eq("status", "sent").is("error", null)).count ?? 0
        : 0;
      if (left === 0) await db.from("marketing_campaigns").update({ status: "cancelled", updated_at: now() }).eq("id", input.id);
      return json({ done: left === 0, remaining: left, stopped, kept, tooLate: !future && campaign.status === "scheduled" });
    }

    if (input.action === "detail") {
      const [campaign, stats, recipients] = await Promise.all([
        campaignOf(db, input.id),
        db.rpc("marketing_campaign_stats"),
        db.from("marketing_recipients")
          .select("id, email, name, city, role, status, delivery, error, sent_at, opened_at, clicked_at, clicks, banner_clicks, unsubscribed_at")
          .eq("campaign_id", input.id).order("email").limit(1000),
      ]);
      if (!campaign) return json({ error: "Campaign not found." }, 404);
      fail(stats.error); fail(recipients.error);
      return json({
        campaign, recipients: recipients.data ?? [],
        stats: (stats.data ?? []).find((row: { campaign_id: string }) => row.campaign_id === input.id) ?? null,
      });
    }

    if (input.action === "sync") {
      let query = db.from("marketing_recipients").select("id, email, uid, provider_message_id, delivery")
        .eq("campaign_id", input.id).eq("status", "sent").not("provider_message_id", "is", null).order("id").limit(25);
      if (input.after) query = query.gt("id", input.after);
      const { data: rows, error } = await query;
      fail(error);
      let updated = 0;
      for (const row of rows ?? []) {
        if (["delivered", "bounced", "complained"].includes(row.delivery ?? "")) continue;
        const { state, refused } = await deliveryState(row.provider_message_id);
        if (refused) return json({ error: "The mail service key can only send emails, so delivery results cannot be read." }, 502);
        if (state) {
          const delivery = ["delivered", "opened", "clicked"].includes(state) ? "delivered" : state;
          await db.from("marketing_recipients").update({ delivery }).eq("id", row.id);
          // An address that bounced or complained gets no more promotional emails.
          if (delivery === "bounced" || delivery === "complained") await unsubscribe(db, row.email, delivery, input.id, row.uid);
          updated++;
        }
        await pause(450);
      }
      const last = rows?.length ? rows[rows.length - 1].id : null;
      return json({ done: (rows ?? []).length < 25, after: last, updated });
    }

    if (input.action === "unsubscribes") {
      const { data, error, count } = await db.from("marketing_unsubscribes")
        .select("email, reason, status, created_at, updated_at, marketing_campaigns(name)", { count: "exact" })
        .order("updated_at", { ascending: false }).order("email").limit(1000);
      fail(error);
      return json({ rows: data ?? [], total: count ?? 0 });
    }

    if (input.action === "setSubscription") {
      const email = cleanEmail(input.email);
      if (!validEmail(email)) return json({ error: "Enter a valid email address." }, 400);
      if (input.subscribed) {
        const { error } = await db.from("marketing_unsubscribes").update({ status: "subscribed", updated_at: now() }).eq("email", email);
        fail(error);
      } else await unsubscribe(db, email, "admin");
      return json({ ok: true });
    }

    if (input.action === "saveSettings") {
      const replyTo = cleanEmail(input.settings.reply_to);
      if (!validEmail(replyTo)) return json({ error: "Enter a valid reply-to email address." }, 400);
      const values = {
        sender_name: input.settings.sender_name.replace(/[<>"]/g, ""), reply_to: replyTo, footer: input.settings.footer,
        default_banner: input.settings.default_banner ? safeUrl(input.settings.default_banner, "") || null : null,
        button_color: input.settings.button_color, website_link: safeUrl(input.settings.website_link, SITE),
        app_link: safeUrl(input.settings.app_link, `${SITE}/download`), updated_at: now(),
      };
      const { data, error } = await db.from("marketing_settings").update(values).eq("id", true).select("*").single();
      fail(error);
      return json({ settings: data });
    }
    return json({ error: "Unknown action." }, 400);
  } catch (error) {
    console.error("marketing failed:", error instanceof Error ? error.message : error);
    return json({ error: "The request could not be completed. Please try again." }, 500);
  }
});
