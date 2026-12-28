import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { myPakLabsIcon } from "@/lib/brand";
import { marketing, SITE, type Overview } from "@/lib/marketing";

const SettingsTab = ({ overview }: { overview: Overview }) => {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    sender_name: overview.settings.sender_name ?? "MyPakLabs", reply_to: overview.settings.reply_to ?? "support@mypaklabs.com",
    footer: overview.settings.footer ?? "", default_banner: overview.settings.default_banner ?? "",
    button_color: overview.settings.button_color ?? "#00b4d8", website_link: overview.settings.website_link ?? SITE,
    app_link: overview.settings.app_link ?? `${SITE}/download`,
  });
  const save = useMutation({
    mutationFn: () => marketing({ action: "saveSettings", settings: { ...form, default_banner: form.default_banner.trim() || null } }),
    onSuccess: () => { toast.success("Marketing settings saved."); void queryClient.invalidateQueries({ queryKey: ["marketing", "overview"] }); },
    onError: (error) => toast.error(error instanceof Error ? error.message : "The settings could not be saved."),
  });
  const field = (key: keyof typeof form, label: string, hint?: string, type = "text") => (
    <div className="space-y-1.5">
      <Label htmlFor={`ms-${key}`}>{label}</Label>
      <Input id={`ms-${key}`} type={type} value={form[key]} onChange={(event) => setForm((before) => ({ ...before, [key]: event.target.value }))} className={type === "color" ? "h-10 w-24 p-1" : undefined} />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
  return (
    <Card className="max-w-3xl">
      <CardHeader><CardTitle>Marketing Settings</CardTitle></CardHeader>
      <CardContent className="grid gap-4 md:grid-cols-2">
        {field("sender_name", "Default Sender Name")}
        <div className="space-y-1.5">
          <Label>Default Sender Email</Label>
          <Input value={overview.sender_email} readOnly disabled />
          <p className="text-xs text-muted-foreground">The verified MyPakLabs sending address. Promotional emails can only go out from it.</p>
        </div>
        {field("reply_to", "Reply-to Email", undefined, "email")}
        {field("button_color", "Default CTA Button Colour", undefined, "color")}
        <div className="space-y-1.5 md:col-span-2">
          <Label htmlFor="ms-footer">Default Email Footer</Label>
          <Textarea id="ms-footer" rows={2} value={form.footer} onChange={(event) => setForm((before) => ({ ...before, footer: event.target.value }))} />
        </div>
        <div className="md:col-span-2">{field("default_banner", "Default Promotional Banner (picture link)", "Used when a campaign has no picture of its own. Leave empty for none.")}</div>
        {field("website_link", "Default Website Link")}
        {field("app_link", "Default App Link")}
        <div className="space-y-1.5">
          <Label>MyPakLabs Logo</Label>
          <div className="flex items-center gap-3 rounded-md border p-2"><img src={myPakLabsIcon} alt="MyPakLabs logo" className="h-10 w-10 rounded-lg" /><span className="text-sm text-muted-foreground">Shown at the top of every email.</span></div>
        </div>
        <div className="space-y-1.5">
          <Label>Email Preference / Unsubscribe Link</Label>
          <p className="break-all rounded-md border bg-muted/40 px-3 py-2 text-sm">{SITE}/email-preferences</p>
          <p className="text-xs text-muted-foreground">Added to every promotional email automatically, with each person's own private link.</p>
        </div>
        <div className="md:col-span-2">
          <Button disabled={save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Save className="mr-1 h-4 w-4" />} Save settings
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};

export default SettingsTab;
