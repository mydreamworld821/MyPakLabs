import { useState } from "react";
import { toast } from "sonner";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { discountedPrice, labPartner, rupees } from "@/lib/labPartner";

export interface LabPackage {
  id: string;
  name: string;
  description: string | null;
  original_price: number;
  discount_percentage: number;
  discounted_price: number;
  tests_included: { name: string; details?: string }[];
  is_active: boolean;
}

const empty = { id: "", name: "", description: "", original_price: "", discount: "0", tests: "", is_active: true };

const PackagesTab = ({ packages, onChanged }: { packages: LabPackage[]; onChanged: () => Promise<unknown> }) => {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);

  const price = Number(form.original_price) || 0;
  const discount = Math.min(Math.max(Number(form.discount) || 0, 0), 100);

  const startEdit = (pkg: LabPackage) => {
    setForm({
      id: pkg.id, name: pkg.name, description: pkg.description ?? "", original_price: String(pkg.original_price),
      discount: String(pkg.discount_percentage ?? 0), tests: (pkg.tests_included ?? []).map((test) => test.name).join("\n"),
      is_active: pkg.is_active !== false,
    });
    setOpen(true);
  };

  const save = async () => {
    const names = [...new Set(form.tests.split("\n").map((line) => line.trim()).filter(Boolean))];
    if (!form.name.trim() || price <= 0 || names.length === 0) {
      toast.error("Please enter the package name, price and at least one test.");
      return;
    }
    setSaving(true);
    const { error } = await labPartner({
      action: "savePackage",
      pkg: {
        ...(form.id ? { id: form.id } : {}), name: form.name.trim(), description: form.description.trim() || null,
        original_price: price, discount_percentage: discount,
        tests_included: names.slice(0, 200).map((name) => ({ name })), is_active: form.is_active,
      },
    });
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Package saved");
    setOpen(false);
    await onChanged();
  };

  const remove = async (pkg: LabPackage) => {
    if (!window.confirm(`Delete the package "${pkg.name}"?`)) return;
    const { error } = await labPartner({ action: "deletePackage", id: pkg.id });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Package deleted");
    await onChanged();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Bundle several tests into one package with a single price.</p>
        <Button onClick={() => { setForm(empty); setOpen(true); }}><Plus className="w-4 h-4 mr-1" /> Add package</Button>
      </div>

      {packages.length === 0 ? (
        <Card><CardContent className="p-8 text-center text-muted-foreground">No health packages yet.</CardContent></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {packages.map((pkg) => (
            <Card key={pkg.id}>
              <CardContent className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-foreground">{pkg.name}</p>
                    <p className="text-xs text-muted-foreground">{pkg.tests_included?.length ?? 0} tests</p>
                  </div>
                  <Badge variant={pkg.is_active ? "default" : "secondary"}>{pkg.is_active ? "Active" : "Hidden"}</Badge>
                </div>
                {pkg.description && <p className="text-sm text-muted-foreground">{pkg.description}</p>}
                <p className="text-sm">
                  <span className="line-through text-muted-foreground mr-2">{rupees(pkg.original_price)}</span>
                  <span className="font-semibold text-foreground">{rupees(pkg.discounted_price)}</span>
                  <span className="text-muted-foreground"> ({pkg.discount_percentage ?? 0}% off)</span>
                </p>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => startEdit(pkg)}><Pencil className="w-4 h-4 mr-1" /> Edit</Button>
                  <Button size="sm" variant="outline" onClick={() => remove(pkg)}><Trash2 className="w-4 h-4 mr-1 text-destructive" /> Delete</Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{form.id ? "Edit package" : "Add package"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="pkg-name">Package name *</Label>
              <Input id="pkg-name" value={form.name} maxLength={200} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pkg-description">Description</Label>
              <Textarea id="pkg-description" rows={2} value={form.description} maxLength={2000}
                onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pkg-tests">Tests included * (one per line)</Label>
              <Textarea id="pkg-tests" rows={5} value={form.tests} onChange={(e) => setForm({ ...form, tests: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="pkg-price">Price (PKR) *</Label>
                <Input id="pkg-price" type="number" min={0} value={form.original_price}
                  onChange={(e) => setForm({ ...form, original_price: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pkg-discount">Discount (%)</Label>
                <Input id="pkg-discount" type="number" min={0} max={100} value={form.discount}
                  onChange={(e) => setForm({ ...form, discount: e.target.value })} />
              </div>
            </div>
            <div className="rounded-md bg-muted/50 px-3 py-2 text-sm flex justify-between">
              <span className="text-muted-foreground">Discounted price (worked out automatically)</span>
              <span className="font-semibold text-foreground">{rupees(discountedPrice(price, discount))}</span>
            </div>
            <div className="flex items-center justify-between">
              <Label htmlFor="pkg-active">Show to patients</Label>
              <Switch id="pkg-active" checked={form.is_active} onCheckedChange={(value) => setForm({ ...form, is_active: value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving && <Loader2 className="w-4 h-4 animate-spin mr-1" />}Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PackagesTab;
