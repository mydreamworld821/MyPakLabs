import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Loader2, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import BulkTestsUpload from "@/components/lab-dashboard/BulkTestsUpload";
import { discountedPrice, discountPercent, labPartner, rupees, type LabTestRow } from "@/lib/labPartner";

const PAGE = 100;
const empty = { id: "", test_id: "", name: "", category: "", price: "", discount: "0", is_available: true };

const TestsTab = ({ tests, defaultDiscount, labName = "", onChanged }: { tests: LabTestRow[]; defaultDiscount: number; labName?: string; onChanged: () => Promise<unknown> }) => {
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const [suggestions, setSuggestions] = useState<{ id: string; name: string; category: string | null }[]>([]);

  const filtered = useMemo(() => {
    const words = search.trim().toLowerCase();
    return words ? tests.filter((test) => test.name.toLowerCase().includes(words)) : tests;
  }, [tests, search]);

  // Suggest tests already in the MyPakLabs list while a new name is typed.
  useEffect(() => {
    if (!open || form.id || form.test_id || form.name.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    const timer: ReturnType<typeof setTimeout> = setTimeout(async () => {
      const { data } = await labPartner({ action: "searchTests", query: form.name.trim() });
      setSuggestions(data?.tests ?? []);
    }, 300);
    return () => clearTimeout(timer);
  }, [open, form.id, form.test_id, form.name]);

  const price = Number(form.price) || 0;
  const discount = Math.min(Math.max(Number(form.discount) || 0, 0), 100);

  const startAdd = () => { setForm({ ...empty, discount: String(defaultDiscount || 0) }); setOpen(true); };
  const startEdit = (test: LabTestRow) => {
    setForm({
      id: test.id, test_id: test.test_id, name: test.name, category: test.category ?? "", price: String(test.price),
      discount: String(discountPercent(test.price, test.discounted_price)), is_available: test.is_available,
    });
    setOpen(true);
  };

  const save = async () => {
    if (!form.name.trim() || price <= 0) {
      toast.error("Please enter the test name and a price.");
      return;
    }
    setSaving(true);
    const { error } = await labPartner({
      action: "saveTest",
      test: {
        ...(form.id ? { id: form.id } : form.test_id ? { test_id: form.test_id } : { name: form.name.trim(), category: form.category.trim() || null }),
        price, discount_percentage: discount, is_available: form.is_available,
      },
    });
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Test saved");
    setOpen(false);
    await onChanged();
  };

  const remove = async (test: LabTestRow) => {
    if (!window.confirm(`Remove "${test.name}" from your lab?`)) return;
    const { error } = await labPartner({ action: "deleteTest", id: test.id });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Test removed");
    await onChanged();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => { setSearch(e.target.value); setLimit(PAGE); }} placeholder="Search your tests" className="pl-9" />
        </div>
        <div className="flex flex-wrap gap-2">
          <BulkTestsUpload tests={tests} labName={labName} onChanged={onChanged} />
          <Button onClick={startAdd}><Plus className="w-4 h-4 mr-1" /> Add test</Button>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">{filtered.length} of {tests.length} tests</p>

      <div className="border border-border rounded-lg overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Test</TableHead>
              <TableHead className="text-right">Price</TableHead>
              <TableHead className="text-right">Discount</TableHead>
              <TableHead className="text-right">Discounted price</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">No tests yet. Add your first test.</TableCell></TableRow>
            ) : filtered.slice(0, limit).map((test) => (
              <TableRow key={test.id}>
                <TableCell>
                  <p className="font-medium text-foreground">{test.name}</p>
                  {test.category && <p className="text-xs text-muted-foreground">{test.category}</p>}
                </TableCell>
                <TableCell className="text-right whitespace-nowrap">{test.price > 0 ? rupees(test.price) : <span className="text-amber-600">Add price</span>}</TableCell>
                <TableCell className="text-right">{discountPercent(test.price, test.discounted_price)}%</TableCell>
                <TableCell className="text-right whitespace-nowrap font-medium">{rupees(test.discounted_price ?? test.price)}</TableCell>
                <TableCell>
                  <Badge variant={test.is_available ? "default" : "secondary"}>{test.is_available ? "Available" : "Hidden"}</Badge>
                </TableCell>
                <TableCell className="text-right whitespace-nowrap">
                  <Button size="icon" variant="ghost" aria-label={`Edit ${test.name}`} onClick={() => startEdit(test)}><Pencil className="w-4 h-4" /></Button>
                  <Button size="icon" variant="ghost" aria-label={`Remove ${test.name}`} onClick={() => remove(test)}><Trash2 className="w-4 h-4 text-destructive" /></Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {filtered.length > limit && (
        <Button variant="outline" className="w-full" onClick={() => setLimit(limit + PAGE)}>Show more</Button>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{form.id ? "Edit test" : "Add test"}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="test-name">Test name *</Label>
              <Input id="test-name" value={form.name} maxLength={200} disabled={!!form.id}
                onChange={(e) => setForm({ ...form, name: e.target.value, test_id: "" })} />
              {suggestions.length > 0 && (
                <div className="border border-border rounded-md max-h-40 overflow-y-auto">
                  {suggestions.map((item) => (
                    <button type="button" key={item.id} className="w-full text-left text-sm px-3 py-1.5 hover:bg-muted"
                      onClick={() => setForm({ ...form, name: item.name, test_id: item.id, category: item.category ?? "" })}>
                      {item.name}
                    </button>
                  ))}
                </div>
              )}
              {!form.id && !form.test_id && form.name.trim().length >= 2 && (
                <p className="text-xs text-muted-foreground">Pick a test from the list, or keep typing to add a new test name.</p>
              )}
            </div>
            {!form.id && !form.test_id && (
              <div className="space-y-1.5">
                <Label htmlFor="test-category">Category</Label>
                <Input id="test-category" value={form.category} maxLength={80} placeholder="Blood, Urine, Imaging..."
                  onChange={(e) => setForm({ ...form, category: e.target.value })} />
              </div>
            )}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="test-price">Price (PKR) *</Label>
                <Input id="test-price" type="number" min={0} value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="test-discount">Discount (%)</Label>
                <Input id="test-discount" type="number" min={0} max={100} value={form.discount} onChange={(e) => setForm({ ...form, discount: e.target.value })} />
              </div>
            </div>
            <div className="rounded-md bg-muted/50 px-3 py-2 text-sm flex justify-between">
              <span className="text-muted-foreground">Discounted price (worked out automatically)</span>
              <span className="font-semibold text-foreground">{rupees(discountedPrice(price, discount))}</span>
            </div>
            <div className="flex items-center justify-between">
              <Label htmlFor="test-available">Available for booking</Label>
              <Switch id="test-available" checked={form.is_available} onCheckedChange={(value) => setForm({ ...form, is_available: value })} />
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

export default TestsTab;
