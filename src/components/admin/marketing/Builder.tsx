import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getDownloadURL, listAll, ref } from "firebase/storage";
import { Check, ChevronLeft, ChevronRight, ImagePlus, Loader2, Monitor, Save, Send, Smartphone, Trash2, Type } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { storage } from "@/lib/firebase";
import { uploadPublicFile } from "@/lib/firebaseFiles";
import {
  audienceLabel, CAMPAIGN_TEMPLATES, CAMPAIGN_TYPES, emptyCampaign, marketing, pktDateTime, ROLE_LABEL, ROLES, safeUrl,
  SAMPLE_READERS, scheduledMoment, sendUntilDone, TIME_ZONES, useAudience, validEmail, VARIABLES,
  type Campaign, type Design, type Overview, type Role,
} from "@/lib/marketing";
import { DESTINATION_GROUPS, type Destination } from "@/lib/marketingDestinations";
import { cn } from "@/lib/utils";
import AudiencePicker, { reach } from "./AudiencePicker";
import EmailPreview, { type PreviewMode } from "./EmailPreview";
import RichText from "./RichText";

const STEPS = ["Campaign Information", "Select Audience", "Email Design", "Add Deep Link", "Preview Email", "Review and Send"];
const IMAGE_FOLDER = "hero-images/marketing";

const Field = ({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) => (
  <div className="space-y-1.5">
    <Label>{label}</Label>
    {children}
    {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
  </div>
);

const PICK = {
  lab: { table: "labs", column: "name", path: (row: any) => `/lab/${row.slug}`, select: "id, name, slug", filter: (q: any) => q.eq("is_active", true) },
  doctor: { table: "doctors", column: "full_name", path: (row: any) => `/doctor/${row.id}`, select: "id, full_name", filter: (q: any) => q.eq("status", "approved").eq("is_active", true) },
  nurse: { table: "public_nurses", column: "full_name", path: (row: any) => `/nurse/${row.id}`, select: "id, full_name", filter: (q: any) => q },
  pharmacy: { table: "medical_stores", column: "name", path: (row: any) => `/pharmacy/${row.id}`, select: "id, name", filter: (q: any) => q.eq("status", "approved").eq("is_active", true) },
  order: { table: "medical_stores", column: "name", path: (row: any) => `/order-medicine/${row.id}`, select: "id, name", filter: (q: any) => q.eq("status", "approved").eq("is_active", true) },
} as const;

/** Finds one lab, doctor, nurse or pharmacy for a "specific page" destination. */
const EntityPicker = ({ kind, onPick }: { kind: keyof typeof PICK; onPick: (name: string, url: string) => void }) => {
  const [term, setTerm] = useState("");
  const source = PICK[kind];
  const found = useQuery({
    queryKey: ["marketing", "destination", kind, term],
    queryFn: async () => {
      let query = source.filter((supabase as any).from(source.table).select(source.select));
      if (term.trim()) query = query.ilike(source.column, `%${term.trim().replace(/[%_,()]/g, " ")}%`);
      const { data, error } = await query.order(source.column).limit(20);
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });
  return (
    <div className="space-y-2 rounded-lg border bg-muted/30 p-3">
      <Input placeholder="Search by name" aria-label="Search by name" value={term} onChange={(event) => setTerm(event.target.value)} />
      {found.isLoading ? <Loader2 className="h-4 w-4 animate-spin text-primary" /> : found.isError ? (
        <p className="text-sm text-destructive">The list could not be loaded.</p>
      ) : (found.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">Nothing found.</p> : (
        <div className="flex max-h-48 flex-col gap-1 overflow-y-auto">
          {found.data!.map((row) => (
            <Button key={row.id} type="button" variant="ghost" size="sm" className="justify-start"
              onClick={() => onPick(row[source.column], source.path(row))}>{row[source.column]}</Button>
          ))}
        </div>
      )}
    </div>
  );
};

const Builder = ({ overview, onFinished }: { overview: Overview; onFinished: (id: string) => void }) => {
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const audience = useAudience();
  const step = Math.min(6, Math.max(1, Number(params.get("step")) || 1));
  const sourceKey = `${params.get("id") ?? ""}|${params.get("template") ?? ""}|${params.get("copy") ?? ""}`;
  const loaded = useRef<string | null>(null);
  const [campaign, setCampaign] = useState<Campaign>(() => emptyCampaign(overview.settings));
  const [confirmed, setConfirmed] = useState(false);
  const [mode, setMode] = useState<PreviewMode>("desktop");
  const [sampleRole, setSampleRole] = useState<Role>("customer");
  const [testTo, setTestTo] = useState("");
  const [busy, setBusy] = useState<"" | "save" | "test" | "upload" | "send">("");
  const [when, setWhen] = useState<"now" | "later">("now");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("10:00");
  const [zone, setZone] = useState("PKT");
  const [ask, setAsk] = useState(false);
  const [progress, setProgress] = useState<{ total: number; left: number } | null>(null);
  const [pickKind, setPickKind] = useState<Destination["pick"] | null>(null);
  const [showLibrary, setShowLibrary] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // Start from a saved draft, a copy of an earlier campaign, or a ready-made template.
  useEffect(() => {
    if (loaded.current === sourceKey) return;
    loaded.current = sourceKey;
    const id = params.get("id"), copy = params.get("copy"), template = params.get("template");
    const base = emptyCampaign(overview.settings);
    const existing = overview.campaigns.find((item) => item.id === (id ?? copy));
    if (existing) {
      const { status: _s, scheduled_at: _a, sent_at: _b, created_at: _c, updated_at: _d, ...rest } = existing;
      setCampaign({ ...base, ...rest, design: { ...base.design, ...rest.design }, id: id ? existing.id : undefined, name: id ? existing.name : `${existing.name} (copy)` });
    } else {
      const ready = CAMPAIGN_TEMPLATES.find((item) => item.id === template);
      setCampaign(ready ? {
        ...base, name: ready.name, type: ready.type, template: ready.id, subject: ready.subject, preview_text: ready.preview_text,
        audience: { mode: "roles", roles: ready.roles.length === ROLES.length ? [] : ready.roles, emails: null },
        design: { ...base.design, ...ready.design }, link: ready.link,
      } : base);
    }
    setConfirmed(false);
  }, [sourceKey, overview, params]);

  const set = (patch: Partial<Campaign>) => setCampaign((before) => ({ ...before, ...patch }));
  const design = (patch: Partial<Design>) => setCampaign((before) => ({ ...before, design: { ...before.design, ...patch } }));
  const go = (next: number) => setParams((before) => { const out = new URLSearchParams(before); out.set("step", String(next)); return out; });
  const recipients = useMemo(() => reach(audience.data, campaign.audience), [audience.data, campaign.audience]);
  const sample = useMemo(() => {
    const person = recipients.find((item) => item.roles.includes(sampleRole));
    return person ? { ...person } : SAMPLE_READERS[sampleRole];
  }, [recipients, sampleRole]);

  const library = useQuery({
    queryKey: ["marketing", "images"], enabled: showLibrary,
    queryFn: async () => {
      const found = await listAll(ref(storage, IMAGE_FOLDER));
      return Promise.all(found.items.slice(-40).reverse().map((item) => getDownloadURL(item)));
    },
  });

  const problem = (upTo: number): string | null => {
    if (!campaign.name.trim()) return "Give the campaign a name (step 1).";
    if (upTo >= 1 && !campaign.subject.trim()) return "Add the email subject (step 1).";
    if (upTo >= 1 && campaign.reply_to && !validEmail(campaign.reply_to.trim().toLowerCase())) return "The reply-to email is not valid (step 1).";
    if (upTo >= 2 && recipients.length === 0) return "Choose who receives this campaign (step 2).";
    if (upTo >= 2 && !confirmed) return "Tick the audience confirmation (step 2).";
    if (upTo >= 3 && !campaign.design.heading?.trim() && !campaign.design.body_html?.trim()) return "Add a heading or a message (step 3).";
    if (upTo >= 4 && campaign.design.cta_text?.trim() && !campaign.link.url.trim()) return "Choose where the button leads (step 4).";
    if (upTo >= 4 && campaign.link.url.trim() && !safeUrl(campaign.link.url, "")) return "The button link is not a valid web address (step 4).";
    return null;
  };

  const save = async (quiet = false): Promise<string | null> => {
    if (!campaign.name.trim()) { toast.error("Give the campaign a name first."); return null; }
    setBusy("save");
    try {
      const { campaign: saved } = await marketing<{ campaign: Campaign }>({ action: "save", campaign });
      setCampaign((before) => ({ ...before, id: saved.id }));
      loaded.current = `${saved.id}||`;
      setParams((before) => { const out = new URLSearchParams(before); out.set("id", saved.id!); out.delete("template"); out.delete("copy"); return out; }, { replace: true });
      void queryClient.invalidateQueries({ queryKey: ["marketing", "overview"] });
      if (!quiet) toast.success("Draft saved.");
      return saved.id!;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The draft could not be saved.");
      return null;
    } finally { setBusy(""); }
  };

  const upload = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error("Choose a picture (JPG or PNG).");
    if (file.size > 5 * 1024 * 1024) return toast.error("The picture must be smaller than 5 MB.");
    setBusy("upload");
    try {
      const name = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.]+/g, "-").slice(-60)}`;
      const url = await uploadPublicFile("hero-images", `marketing/${name}`, file);
      design({ banner_url: url });
      void queryClient.invalidateQueries({ queryKey: ["marketing", "images"] });
      toast.success("Picture uploaded.");
    } catch {
      toast.error("The picture could not be uploaded.");
    } finally { setBusy(""); if (fileInput.current) fileInput.current.value = ""; }
  };

  const sendTest = async () => {
    if (!validEmail(testTo.trim().toLowerCase())) return toast.error("Enter a valid email address for the test.");
    setBusy("test");
    try {
      await marketing({ action: "test", campaign: { ...campaign, name: campaign.name.trim() || "Untitled campaign" }, to: testTo.trim() });
      toast.success(`Test email sent to ${testTo.trim()}.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The test email could not be sent.");
    } finally { setBusy(""); }
  };

  const scheduledAt = when === "later" ? scheduledMoment(date, time, TIME_ZONES.find((item) => item.id === zone)?.hours ?? 5) : null;

  const launch = async () => {
    setAsk(false);
    const id = await save(true);
    if (!id) return;
    setBusy("send");
    try {
      const started = await marketing<{ recipients: number }>({ action: "launch", id, scheduled_at: scheduledAt });
      setProgress({ total: started.recipients, left: started.recipients });
      const result = await sendUntilDone(id, (left) => setProgress({ total: started.recipients, left }));
      void queryClient.invalidateQueries({ queryKey: ["marketing"] });
      if (result.done) toast.success(scheduledAt ? `Campaign scheduled for ${pktDateTime(scheduledAt)}.` : `Campaign sent to ${started.recipients} people.`);
      else toast.error(`Sending paused: ${result.note} Open Campaign History and press Continue sending.`);
      onFinished(id);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The campaign could not be sent.");
      void queryClient.invalidateQueries({ queryKey: ["marketing", "overview"] });
    } finally { setBusy(""); setProgress(null); }
  };

  const next = () => {
    const issue = problem(step);
    if (issue) return toast.error(issue);
    go(step + 1);
  };
  const d = campaign.design;
  const text = (key: keyof Design, placeholder = "") => (
    <Input value={(d[key] as string) ?? ""} placeholder={placeholder} onChange={(event) => design({ [key]: event.target.value })} />
  );

  return (
    <div className="space-y-5">
      <ol className="grid grid-cols-2 gap-2 md:grid-cols-6">
        {STEPS.map((title, index) => {
          const number = index + 1;
          return (
            <li key={title}>
              <button type="button" onClick={() => go(number)} aria-current={number === step ? "step" : undefined}
                className={cn("flex w-full items-center gap-2 rounded-lg border p-2 text-left text-xs font-medium transition-colors",
                  number === step ? "border-primary bg-primary text-primary-foreground" : number < step ? "border-primary/40 bg-primary/5" : "text-muted-foreground")}>
                <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px]", number === step && "border-primary-foreground")}>
                  {number < step ? <Check className="h-3.5 w-3.5" /> : number}
                </span>
                {title}
              </button>
            </li>
          );
        })}
      </ol>

      {step === 1 && (
        <Card>
          <CardHeader><CardTitle>Campaign Information</CardTitle></CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <Field label="Campaign Name"><Input value={campaign.name} maxLength={150} onChange={(event) => set({ name: event.target.value })} placeholder="e.g. Winter lab test offer" /></Field>
            <Field label="Campaign Type">
              <Select value={campaign.type} onValueChange={(type) => set({ type })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{CAMPAIGN_TYPES.map((type) => <SelectItem key={type} value={type}>{type}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <div className="md:col-span-2">
              <Field label="Internal Campaign Description" hint="Only you see this.">
                <Textarea rows={2} value={campaign.description} maxLength={1000} onChange={(event) => set({ description: event.target.value })} />
              </Field>
            </div>
            <Field label="Email Subject"><Input value={campaign.subject} maxLength={150} onChange={(event) => set({ subject: event.target.value })} /></Field>
            <Field label="Preview Text" hint="The short line shown after the subject in the inbox.">
              <Input value={campaign.preview_text} maxLength={200} onChange={(event) => set({ preview_text: event.target.value })} />
            </Field>
            <Field label="Sender Name"><Input value={campaign.sender_name} maxLength={60} onChange={(event) => set({ sender_name: event.target.value })} /></Field>
            <Field label="Sender Email" hint="Promotional emails always go out from this verified address.">
              <Input value={overview.sender_email} disabled readOnly />
            </Field>
            <Field label="Reply-to Email"><Input type="email" value={campaign.reply_to} onChange={(event) => set({ reply_to: event.target.value })} /></Field>
          </CardContent>
        </Card>
      )}

      {step === 2 && (
        <Card>
          <CardHeader><CardTitle>Select Audience</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <AudiencePicker data={audience.data} loading={audience.isLoading} value={campaign.audience}
              onChange={(value) => { set({ audience: value }); setConfirmed(false); }} />
            {audience.isError && <p className="text-sm text-destructive">The audience could not be loaded. Please refresh the page.</p>}
            <label className="flex items-start gap-3 rounded-lg border border-primary/40 bg-primary/5 p-3 text-sm">
              <Checkbox checked={confirmed} disabled={!recipients.length} onCheckedChange={(on) => setConfirmed(on === true)} className="mt-0.5" />
              <span>
                I confirm this campaign goes to <b>{recipients.length}</b> {recipients.length === 1 ? "person" : "people"}:{" "}
                {audienceLabel(campaign.audience, ROLE_LABEL)}. Unsubscribed and invalid addresses are left out.
              </span>
            </label>
          </CardContent>
        </Card>
      )}

      {step === 3 && (
        <div className="grid gap-5 xl:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Email Design</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <Field label="Start from a template" hint="Choosing a template replaces the subject, text, button and link below.">
                <Select value={campaign.template ?? "none"} onValueChange={(id) => {
                  const ready = CAMPAIGN_TEMPLATES.find((item) => item.id === id);
                  if (!ready) return set({ template: null });
                  setCampaign((before) => ({
                    ...before, template: ready.id, type: ready.type, subject: ready.subject, preview_text: ready.preview_text, link: ready.link,
                    design: { ...before.design, heading: "", subheading: "", body_html: "", extra_html: "", offer_heading: "", discount: "", offer_description: "", offer_expiry: "", feature_heading: "", feature_description: "", ...ready.design },
                  }));
                }}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No template</SelectItem>
                    {CAMPAIGN_TEMPLATES.map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>

              <div className="space-y-3 rounded-lg border p-3">
                <div className="flex items-center justify-between">
                  <Label>Promotional Banner Image</Label>
                  <span className="text-xs text-muted-foreground">The MyPakLabs logo is always shown in the header.</span>
                </div>
                {d.banner_url ? (
                  <img src={d.banner_url} alt={d.banner_alt || "Promotional banner"} className="max-h-48 w-full rounded-md border object-contain bg-muted" />
                ) : <div className="flex h-28 items-center justify-center rounded-md border border-dashed text-sm text-muted-foreground">No picture yet</div>}
                <input ref={fileInput} type="file" accept="image/*" className="hidden" aria-label="Upload promotional image" onChange={(event) => upload(event.target.files?.[0])} />
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" disabled={busy === "upload"} onClick={() => fileInput.current?.click()}>
                    {busy === "upload" ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <ImagePlus className="mr-1 h-4 w-4" />}
                    {d.banner_url ? "Replace image" : "Upload image"}
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => setShowLibrary((on) => !on)}>Choose from earlier images</Button>
                  {d.banner_url && <Button type="button" variant="ghost" size="sm" onClick={() => design({ banner_url: "" })}><Trash2 className="mr-1 h-4 w-4" /> Remove</Button>}
                </div>
                {showLibrary && (
                  library.isLoading ? <Loader2 className="h-4 w-4 animate-spin text-primary" /> : library.isError ? (
                    <p className="text-sm text-destructive">Earlier images could not be loaded.</p>
                  ) : (library.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">No earlier images yet.</p> : (
                    <div className="grid grid-cols-4 gap-2">
                      {library.data!.map((url) => (
                        <button key={url} type="button" onClick={() => design({ banner_url: url })} className={cn("overflow-hidden rounded-md border-2", d.banner_url === url ? "border-primary" : "border-transparent")}>
                          <img src={url} alt="Earlier promotional picture" className="h-16 w-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )
                )}
                <div className="grid gap-3 md:grid-cols-2">
                  <Field label="Image display size">
                    <Select value={String(d.banner_width ?? 100)} onValueChange={(value) => design({ banner_width: Number(value) })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="100">Full width</SelectItem><SelectItem value="75">Medium</SelectItem><SelectItem value="50">Small</SelectItem></SelectContent>
                    </Select>
                  </Field>
                  <Field label="Image alternative text">{text("banner_alt", "Describes the picture")}</Field>
                </div>
              </div>

              <Field label="Main Heading">{text("heading")}</Field>
              <Field label="Subheading">{text("subheading")}</Field>
              <Field label="Promotional Description"><RichText label="Promotional description" value={d.body_html ?? ""} onChange={(body_html) => design({ body_html })} /></Field>
              <div className="grid gap-3 rounded-lg border p-3 md:grid-cols-2">
                <p className="text-sm font-semibold md:col-span-2">Highlighted Offer (optional)</p>
                <Field label="Offer Heading">{text("offer_heading", "e.g. Winter Health Offer")}</Field>
                <Field label="Discount Percentage"><Input inputMode="numeric" value={d.discount ?? ""} placeholder="e.g. 20" onChange={(event) => design({ discount: event.target.value.replace(/[^0-9.]/g, "").slice(0, 5) })} /></Field>
                <Field label="Offer Description">{text("offer_description")}</Field>
                <Field label="Offer Validity">{text("offer_expiry", "e.g. 31 January 2027")}</Field>
              </div>
              <div className="grid gap-3 rounded-lg border p-3">
                <p className="text-sm font-semibold">New Feature (optional)</p>
                <Field label="Feature Heading">{text("feature_heading")}</Field>
                <Field label="Feature Description"><Textarea rows={2} value={d.feature_description ?? ""} onChange={(event) => design({ feature_description: event.target.value })} /></Field>
              </div>
              <Field label="Additional Content"><RichText label="Additional content" minHeight={90} value={d.extra_html ?? ""} onChange={(extra_html) => design({ extra_html })} /></Field>
              <div className="grid gap-3 md:grid-cols-3">
                <Field label="Call-to-Action Button Text">{text("cta_text", "e.g. Book a Lab Test")}</Field>
                <Field label="Button colour">
                  <Input type="color" className="h-10 p-1" value={d.button_color || overview.settings.button_color || "#00b4d8"} onChange={(event) => design({ button_color: event.target.value })} />
                </Field>
                <Field label="Button shape">
                  <Select value={d.button_shape ?? "rounded"} onValueChange={(value) => design({ button_shape: value as Design["button_shape"] })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="rounded">Rounded</SelectItem><SelectItem value="pill">Pill</SelectItem><SelectItem value="square">Square</SelectItem></SelectContent>
                  </Select>
                </Field>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="Sign-off">{text("signoff", "MyPakLabs Team")}</Field>
                <Field label="Footer Message" hint="Empty uses the default footer from Marketing Settings.">{text("footer")}</Field>
              </div>
              <div className="rounded-lg border bg-muted/30 p-3">
                <p className="text-sm font-semibold">Personalization variables</p>
                <p className="mb-2 text-xs text-muted-foreground">Type these anywhere in the subject or text; each person sees their own value, and an empty value gets a friendly fallback.</p>
                <div className="flex flex-wrap gap-1.5">
                  {VARIABLES.map((name) => (
                    <button key={name} type="button" title="Copy" className="rounded border bg-background px-1.5 py-0.5 font-mono text-[11px] hover:border-primary"
                      onClick={() => { void navigator.clipboard?.writeText(`{{${name}}}`); toast.success(`Copied {{${name}}}`); }}>{`{{${name}}}`}</button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
          <div className="xl:sticky xl:top-20 xl:self-start">
            <EmailPreview campaign={campaign} settings={overview.settings} reader={sample} mode="desktop" height={720} />
          </div>
        </div>
      )}

      {step === 4 && (
        <Card>
          <CardHeader><CardTitle>Add Deep Link</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Choose the MyPakLabs page the button and the banner image open. Links to www.mypaklabs.com open inside the MyPakLabs app when it is installed, and in the browser otherwise.
            </p>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {DESTINATION_GROUPS.map((group) => (
                <div key={group.title} className="rounded-lg border p-3">
                  <p className="mb-2 text-sm font-semibold">{group.title}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {group.items.map((item) => {
                      const active = campaign.link.name === item.name || (item.pick && pickKind === item.pick);
                      return (
                        <Button key={item.name} type="button" size="sm" variant={active ? "default" : "outline"}
                          onClick={() => {
                            if (item.pick) return setPickKind(item.pick);
                            setPickKind(null);
                            set({ link: { name: item.name, url: item.url } });
                          }}>{item.name}</Button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            {pickKind && <EntityPicker kind={pickKind} onPick={(name, url) => { set({ link: { name, url } }); setPickKind(null); }} />}
            <div className="grid gap-4 rounded-lg border p-3 md:grid-cols-2">
              <p className="text-sm font-semibold md:col-span-2">Destination (or paste a custom link)</p>
              <Field label="Destination Name"><Input value={campaign.link.name} maxLength={120} onChange={(event) => set({ link: { ...campaign.link, name: event.target.value } })} /></Field>
              <Field label="Destination URL / App Deep Link" hint="A MyPakLabs page such as /labs, or a full https:// address.">
                <Input value={campaign.link.url} maxLength={1000} placeholder="/labs or https://..." onChange={(event) => set({ link: { ...campaign.link, url: event.target.value } })} />
              </Field>
              <Field label="Button Text"><Input value={d.cta_text ?? ""} maxLength={60} placeholder="e.g. Book a Lab Test" onChange={(event) => design({ cta_text: event.target.value })} /></Field>
              <Field label="Opens (web fallback)">
                <p className="break-all rounded-md border bg-muted/40 px-3 py-2 text-sm">{campaign.link.url ? safeUrl(campaign.link.url, "Not a valid web address") : "Not chosen yet"}</p>
              </Field>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 5 && (
        <Card>
          <CardHeader><CardTitle>Preview Email</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {([["desktop", "Desktop Preview", Monitor], ["mobile", "Mobile Preview", Smartphone], ["text", "Plain Text Preview", Type]] as const).map(([id, label, Icon]) => (
                <Button key={id} type="button" size="sm" variant={mode === id ? "default" : "outline"} onClick={() => setMode(id)}><Icon className="mr-1 h-4 w-4" /> {label}</Button>
              ))}
              <div className="ml-auto flex items-center gap-2">
                <span className="text-sm text-muted-foreground">Preview as</span>
                <Select value={sampleRole} onValueChange={(value) => setSampleRole(value as Role)}>
                  <SelectTrigger className="w-48" aria-label="Preview as"><SelectValue /></SelectTrigger>
                  <SelectContent>{ROLES.map((role) => <SelectItem key={role} value={role}>{ROLE_LABEL[role]}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <EmailPreview campaign={campaign} settings={overview.settings} reader={sample} mode={mode} />
            <p className="text-sm text-muted-foreground">Button and banner open: <span className="break-all font-medium text-foreground">{campaign.link.url ? safeUrl(campaign.link.url) : "not chosen yet"}</span></p>
            <div className="flex flex-wrap items-end gap-2 rounded-lg border p-3">
              <div className="min-w-56 flex-1"><Field label="Send Test Email"><Input type="email" placeholder="you@example.com" value={testTo} onChange={(event) => setTestTo(event.target.value)} /></Field></div>
              <Button type="button" variant="outline" disabled={busy === "test"} onClick={sendTest}>
                {busy === "test" ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Send className="mr-1 h-4 w-4" />} Send Test Email
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 6 && (
        <div className="grid gap-5 xl:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Review and Send</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <dl className="divide-y rounded-lg border text-sm">
                {[
                  ["Campaign name", campaign.name || "—"],
                  ["Subject", campaign.subject || "—"],
                  ["Selected audience", audienceLabel(campaign.audience, ROLE_LABEL)],
                  ["Total eligible recipients", String(recipients.length)],
                  ["Promotional image", d.banner_url ? "Attached" : "None"],
                  ["Button", d.cta_text ? `${d.cta_text} → ${campaign.link.name || campaign.link.url || "not chosen"}` : "No button"],
                  ["CTA destination", campaign.link.url ? safeUrl(campaign.link.url) : "—"],
                  ["Sender", `${campaign.sender_name || overview.settings.sender_name || "MyPakLabs"} <${overview.sender_email}>`],
                  ["Reply-to", campaign.reply_to || overview.settings.reply_to || overview.sender_email],
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-4 px-3 py-2"><dt className="text-muted-foreground">{label}</dt><dd className="break-all text-right font-medium">{value}</dd></div>
                ))}
              </dl>
              {d.banner_url && <img src={d.banner_url} alt={d.banner_alt || "Promotional banner"} className="max-h-40 rounded-md border object-contain" />}
              <RadioGroup value={when} onValueChange={(value) => setWhen(value as "now" | "later")} className="grid gap-2 md:grid-cols-2">
                <label className={cn("flex cursor-pointer items-start gap-3 rounded-lg border p-3", when === "now" && "border-primary bg-primary/5")}>
                  <RadioGroupItem value="now" className="mt-1" /><span><b className="block">Send Now</b><span className="text-sm text-muted-foreground">Send the campaign immediately.</span></span>
                </label>
                <label className={cn("flex cursor-pointer items-start gap-3 rounded-lg border p-3", when === "later" && "border-primary bg-primary/5")}>
                  <RadioGroupItem value="later" className="mt-1" /><span><b className="block">Schedule Campaign</b><span className="text-sm text-muted-foreground">Pick a date and time, up to 30 days ahead.</span></span>
                </label>
              </RadioGroup>
              {when === "later" && (
                <div className="grid gap-3 md:grid-cols-3">
                  <Field label="Date"><Input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></Field>
                  <Field label="Time"><Input type="time" value={time} onChange={(event) => setTime(event.target.value)} /></Field>
                  <Field label="Time zone">
                    <Select value={zone} onValueChange={setZone}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{TIME_ZONES.map((item) => <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>)}</SelectContent>
                    </Select>
                  </Field>
                  {scheduledAt && <p className="text-sm text-muted-foreground md:col-span-3">Will be sent on <b>{pktDateTime(scheduledAt)}</b>.</p>}
                </div>
              )}
              {progress && (
                <div className="space-y-2 rounded-lg border p-3">
                  <p className="text-sm font-medium">{scheduledAt ? "Scheduling" : "Sending"} {progress.total - progress.left} of {progress.total}… keep this page open.</p>
                  <Progress value={progress.total ? ((progress.total - progress.left) / progress.total) * 100 : 0} />
                </div>
              )}
              <Button type="button" size="lg" className="w-full" disabled={busy !== ""}
                onClick={() => {
                  const issue = problem(6);
                  if (issue) return toast.error(issue);
                  if (when === "later" && !scheduledAt) return toast.error("Choose the date and time for the campaign.");
                  setAsk(true);
                }}>
                {busy === "send" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                {when === "now" ? `Send campaign to ${recipients.length} people` : "Schedule campaign"}
              </Button>
            </CardContent>
          </Card>
          <EmailPreview campaign={campaign} settings={overview.settings} reader={sample} mode="desktop" height={720} />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="outline" disabled={step === 1} onClick={() => go(step - 1)}><ChevronLeft className="mr-1 h-4 w-4" /> Back</Button>
        <div className="flex items-center gap-2">
          {campaign.id && <Badge variant="secondary">Draft saved</Badge>}
          <Button type="button" variant="outline" disabled={busy !== ""} onClick={() => save()}>
            {busy === "save" ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Save className="mr-1 h-4 w-4" />} Save as Draft
          </Button>
          {step < 6 && <Button type="button" onClick={next}>Next <ChevronRight className="ml-1 h-4 w-4" /></Button>}
        </div>
      </div>

      <AlertDialog open={ask} onOpenChange={setAsk}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{when === "now" ? "Send this campaign now?" : "Schedule this campaign?"}</AlertDialogTitle>
            <AlertDialogDescription>
              "{campaign.subject}" goes to {recipients.length} {recipients.length === 1 ? "person" : "people"} ({audienceLabel(campaign.audience, ROLE_LABEL)})
              {scheduledAt ? ` on ${pktDateTime(scheduledAt)}` : " right away"}. {when === "now" ? "This cannot be undone." : "You can cancel it before that time."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Go back</AlertDialogCancel>
            <AlertDialogAction onClick={launch}>{when === "now" ? "Yes, send now" : "Yes, schedule"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Builder;
