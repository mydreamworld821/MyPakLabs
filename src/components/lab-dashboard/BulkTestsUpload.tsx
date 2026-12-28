import { useRef, useState } from "react";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { Download, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { discountPercent, labPartner, rupees, type LabTestRow } from "@/lib/labPartner";
import { mergeTest, sheetRows, type ImportRow } from "../../../supabase/functions/lab-partner/bulkTests";

const CHUNK = 1000;
const RULES = [
  "Only test_name is required",
  "Price & discount are optional (add later manually)",
  "Discounted price is auto-calculated",
  "Duplicate test names are auto-removed",
  "Existing tests will be merged/updated",
  "Template shows only this lab's tests",
];

/** Adds or updates many tests at once from an Excel sheet with test_name, original_price and discount_%. */
const BulkTestsUpload = ({ tests, labName, onChanged }: { tests: LabTestRow[]; labName: string; onChanged: () => Promise<unknown> }) => {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [fileName, setFileName] = useState("");
  const [removed, setRemoved] = useState(0);
  const [saving, setSaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const reset = () => {
    setRows([]); setFileName(""); setRemoved(0);
    if (input.current) input.current.value = "";
  };

  const downloadTemplate = () => {
    const sheet = XLSX.utils.aoa_to_sheet([
      ["test_name *", "original_price", "discount_%"],
      ...tests.map((test) => [test.name, test.price || "", discountPercent(test.price, test.discounted_price) || ""]),
    ]);
    sheet["!cols"] = [{ wch: 45 }, { wch: 16 }, { wch: 12 }];
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Tests");
    const name = labName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "lab";
    XLSX.writeFile(book, `${name}-tests-template.xlsx`);
  };

  const readFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const book = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const records = XLSX.utils.sheet_to_json<Record<string, unknown>>(book.Sheets[book.SheetNames[0]], { defval: "" });
      const clean = sheetRows(records);
      if (!clean.length) {
        reset();
        toast.error("No tests found. The first row must have the headings test_name, original_price and discount_%.");
        return;
      }
      const named = records.filter((record) => Object.values(record).some((value) => String(value).trim())).length;
      setRows(clean);
      setFileName(file.name);
      setRemoved(Math.max(named - clean.length, 0));
    } catch {
      reset();
      toast.error("This file could not be read. Please upload an Excel (.xlsx) file.");
    }
  };

  const upload = async () => {
    setSaving(true);
    let added = 0, updated = 0;
    for (let from = 0; from < rows.length; from += CHUNK) {
      const { data, error } = await labPartner({ action: "importTests", rows: rows.slice(from, from + CHUNK) });
      if (error) {
        setSaving(false);
        toast.error(`${error.message}${from ? ` (${from} tests were already saved)` : ""}`);
        await onChanged();
        return;
      }
      added += data?.added ?? 0;
      updated += data?.updated ?? 0;
    }
    setSaving(false);
    toast.success(`${added} tests added, ${updated} updated`);
    reset();
    setOpen(false);
    await onChanged();
  };

  const byName = new Map(tests.map((test) => [test.name.toLowerCase(), test]));
  const noPrice = rows.filter((row) => row.price == null && !byName.get(row.name.toLowerCase())?.price).length;

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}><FileSpreadsheet className="w-4 h-4 mr-1" /> Bulk upload (Excel)</Button>
      <Dialog open={open} onOpenChange={(value) => { if (!saving) { setOpen(value); if (!value) reset(); } }}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Add tests in bulk</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="rounded-lg border border-border p-3 space-y-3">
              <p className="text-sm font-semibold text-foreground">Excel Format (.xlsx)</p>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-muted-foreground border-b border-border">
                      <th className="py-1 pr-3 font-medium">test_name *</th>
                      <th className="py-1 pr-3 font-medium">original_price</th>
                      <th className="py-1 font-medium">discount_%</th>
                    </tr>
                  </thead>
                  <tbody className="text-foreground">
                    <tr><td className="py-1 pr-3">CBC</td><td className="pr-3">500</td><td>20</td></tr>
                    <tr><td className="py-1 pr-3">Thyroid Panel</td><td className="pr-3">1200</td><td /></tr>
                    <tr><td className="py-1 pr-3">Lipid Profile</td><td className="pr-3" /><td /></tr>
                  </tbody>
                </table>
              </div>
              <ul className="text-xs text-muted-foreground space-y-1">
                {RULES.map((rule) => <li key={rule}>✓ {rule}</li>)}
              </ul>
            </div>

            <Button variant="outline" className="w-full" onClick={downloadTemplate}>
              <Download className="w-4 h-4 mr-1" /> Download template ({tests.length} tests)
            </Button>

            <div>
              <input ref={input} type="file" accept=".xlsx,.xls,.csv" className="hidden" aria-label="Excel file with tests"
                onChange={(event) => readFile(event.target.files?.[0])} />
              <Button variant="secondary" className="w-full" disabled={saving} onClick={() => input.current?.click()}>
                <Upload className="w-4 h-4 mr-1" /> {fileName ? "Choose another file" : "Choose Excel file"}
              </Button>
            </div>

            {rows.length > 0 && (
              <div className="rounded-lg bg-muted/50 p-3 space-y-2 text-sm">
                <p className="font-medium text-foreground">{fileName}: {rows.length} tests ready</p>
                <p className="text-xs text-muted-foreground">
                  {removed > 0 && `${removed} repeated or empty rows removed. `}
                  {noPrice > 0 && `${noPrice} tests have no price yet; they stay hidden from patients until you add a price.`}
                </p>
                <div className="border border-border rounded-md bg-background overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-muted-foreground border-b border-border">
                        <th className="p-1.5 font-medium">Test</th><th className="p-1.5 font-medium text-right">Price</th>
                        <th className="p-1.5 font-medium text-right">Discounted price</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.slice(0, 8).map((row) => {
                        const result = mergeTest(byName.get(row.name.toLowerCase()) ?? null, row);
                        return (
                          <tr key={row.name} className="border-b border-border last:border-0">
                            <td className="p-1.5">{row.name}</td>
                            <td className="p-1.5 text-right whitespace-nowrap">{result.price > 0 ? rupees(result.price) : "Add later"}</td>
                            <td className="p-1.5 text-right whitespace-nowrap">{result.price > 0 ? rupees(result.discounted_price ?? result.price) : "-"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {rows.length > 8 && <p className="text-xs text-muted-foreground">and {rows.length - 8} more</p>}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={saving} onClick={() => { setOpen(false); reset(); }}>Cancel</Button>
            <Button disabled={saving || rows.length === 0} onClick={upload}>
              {saving && <Loader2 className="w-4 h-4 animate-spin mr-1" />}Upload {rows.length || ""} tests
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default BulkTestsUpload;
