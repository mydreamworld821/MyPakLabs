import { useState } from "react";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import BranchManager, { type Branch } from "@/components/admin/BranchManager";
import ImageUpload from "@/components/admin/ImageUpload";
import { labPartner } from "@/lib/labPartner";

interface Props {
  lab: Record<string, any>;
  uid: string;
  onChanged: () => Promise<unknown>;
}

/** The lab's public details and branches, edited by its partner. Name and visibility stay with MyPakLabs. */
const ProfileTab = ({ lab, uid, onChanged }: Props) => {
  const [form, setForm] = useState({
    description: lab.description ?? "", logo_url: lab.logo_url ?? "", cover_image_url: lab.cover_image_url ?? "",
    opening_time: lab.opening_time ?? "", closing_time: lab.closing_time ?? "",
    contact_phone: lab.contact_phone ?? "", contact_email: lab.contact_email ?? "",
    discount_percentage: String(lab.discount_percentage ?? 0),
  });
  const [branches, setBranches] = useState<Branch[]>(Array.isArray(lab.branches) ? lab.branches : []);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const incomplete = branches.find((branch) => !branch.city?.trim() || !branch.name?.trim());
    if (incomplete) {
      toast.error("Every branch needs a city and a name.");
      return;
    }
    setSaving(true);
    const { error } = await labPartner({
      action: "updateLab",
      patch: {
        description: form.description, logo_url: form.logo_url, cover_image_url: form.cover_image_url,
        opening_time: form.opening_time, closing_time: form.closing_time,
        contact_phone: form.contact_phone, contact_email: form.contact_email,
        discount_percentage: Math.round(Math.min(Math.max(Number(form.discount_percentage) || 0, 0), 90)),
        branches: branches.map((branch) => ({
          id: String(branch.id), city: branch.city.trim(), name: branch.name.trim(), address: branch.address ?? "",
          phone: branch.phone ?? "",
          ...(branch.email ? { email: branch.email } : {}),
          ...(branch.google_maps_url ? { google_maps_url: branch.google_maps_url } : {}),
          ...(branch.timing ? { timing: branch.timing } : {}),
        })),
      },
    });
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Lab details saved");
    await onChanged();
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader><CardTitle className="text-lg">Lab details</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Lab name</Label>
              <Input value={lab.name ?? ""} disabled />
              <p className="text-xs text-muted-foreground">Ask MyPakLabs to change the lab's name.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lab-discount">Headline discount for patients (%)</Label>
              <Input id="lab-discount" type="number" min={0} max={90} value={form.discount_percentage}
                onChange={(e) => setForm({ ...form, discount_percentage: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lab-phone">Contact phone</Label>
              <Input id="lab-phone" type="tel" value={form.contact_phone} maxLength={40}
                onChange={(e) => setForm({ ...form, contact_phone: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lab-email">Contact email</Label>
              <Input id="lab-email" type="email" value={form.contact_email} maxLength={254}
                onChange={(e) => setForm({ ...form, contact_email: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lab-open">Opening time</Label>
              <Input id="lab-open" value={form.opening_time} maxLength={20} placeholder="7:00 AM"
                onChange={(e) => setForm({ ...form, opening_time: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lab-close">Closing time</Label>
              <Input id="lab-close" value={form.closing_time} maxLength={20} placeholder="10:00 PM"
                onChange={(e) => setForm({ ...form, closing_time: e.target.value })} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lab-description">About the lab</Label>
            <Textarea id="lab-description" rows={3} value={form.description} maxLength={4000}
              onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <ImageUpload label="Logo" bucket="lab-partner-images" folder={uid} currentUrl={form.logo_url}
              onUpload={(url) => setForm((current) => ({ ...current, logo_url: url }))} aspectRatio="square" />
            <ImageUpload label="Cover picture" bucket="lab-partner-images" folder={uid} currentUrl={form.cover_image_url}
              onUpload={(url) => setForm((current) => ({ ...current, cover_image_url: url }))} aspectRatio="banner" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-lg">Branches</CardTitle></CardHeader>
        <CardContent><BranchManager branches={branches} onChange={setBranches} /></CardContent>
      </Card>

      <Button onClick={save} disabled={saving} size="lg">
        {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
        Save lab details
      </Button>
    </div>
  );
};

export default ProfileTab;
