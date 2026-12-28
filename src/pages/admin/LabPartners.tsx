import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Eye, Loader2, RefreshCw } from "lucide-react";
import AdminLayout from "@/components/admin/AdminLayout";
import MouDocument from "@/components/lab-dashboard/MouDocument";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { labPartner, pktDate, type LabApplication } from "@/lib/labPartner";
import { syncProviderAccount } from "@/lib/providerAccess";
import { LAB_APPLICATIONS_KEY, useLabApplications } from "@/hooks/useLabApplications";
import { cn } from "@/lib/utils";

const BADGE: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800",
  approved: "bg-green-100 text-green-800",
  rejected: "bg-red-100 text-red-800",
};

const FILTERS = ["pending", "approved", "rejected", "all"] as const;
type Filter = (typeof FILTERS)[number];
const ORDER: Record<string, number> = { pending: 0, approved: 1, rejected: 2 };

const AdminLabPartners = () => {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<LabApplication | null>(null);
  const [terms, setTerms] = useState({ share: "0", discount: "0", notes: "" });
  const [busy, setBusy] = useState(false);

  const [searchParams, setSearchParams] = useSearchParams();
  const { applications, isLoading, error, refetch, isFetching } = useLabApplications();
  const requested = searchParams.get("status") as Filter | null;
  const filter: Filter = requested && FILTERS.includes(requested) ? requested : "all";
  const count = (status: Filter) =>
    status === "all" ? applications.length : applications.filter((application) => application.status === status).length;
  // Requests waiting for a decision come first, newest first within each group.
  const shown = applications
    .filter((application) => filter === "all" || application.status === filter)
    .sort((a, b) => (ORDER[a.status] - ORDER[b.status]) || b.created_at.localeCompare(a.created_at));
  const setFilter = (status: Filter) =>
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (status === "all") next.delete("status"); else next.set("status", status);
      return next;
    });

  const open = (application: LabApplication) => {
    setSelected(application);
    setTerms({
      share: String(application.share_percentage ?? 0),
      discount: String(application.patient_discount_percentage ?? 0),
      notes: application.admin_notes ?? "",
    });
  };

  const review = async (decision: "approve" | "reject" | "terms") => {
    if (!selected) return;
    setBusy(true);
    const { data, error: reviewError } = await labPartner({
      action: "review", id: selected.id, decision,
      share_percentage: Math.min(Math.max(Number(terms.share) || 0, 0), 90),
      patient_discount_percentage: Math.round(Math.min(Math.max(Number(terms.discount) || 0, 0), 90)),
      notes: terms.notes.trim(),
    });
    if (reviewError) {
      setBusy(false);
      toast.error(reviewError.message);
      return;
    }
    // Booking access follows the decision: only an approved partner sees the lab's bookings.
    if (decision !== "terms" && data?.lab_id) {
      const { error: accessError } = await syncProviderAccount("lab", data.lab_id, data.firebase_uid, data.status === "approved");
      if (accessError) toast.error(accessError.message);
    }
    setBusy(false);
    toast.success(decision === "approve" ? "Lab partner approved" : decision === "reject" ? "Application rejected" : "Percentages saved");
    setSelected(null);
    await queryClient.invalidateQueries({ queryKey: LAB_APPLICATIONS_KEY });
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Lab Partners</h1>
          <p className="text-muted-foreground">
            Review lab partner applications and their MOU. An approved partner manages that lab from their own Lab Dashboard;
            every lab stays in <Link to="/admin/labs" className="text-primary underline">Labs</Link>, where you can still change anything.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {FILTERS.map((status) => (
            <Button key={status} size="sm" variant={filter === status ? "default" : "outline"} className="capitalize"
              onClick={() => setFilter(status)}>
              {status === "pending" ? "New requests" : status}
              <span className={cn("ml-2 rounded-full px-1.5 text-xs", filter === status ? "bg-primary-foreground/20" : "bg-muted")}>
                {count(status)}
              </span>
            </Button>
          ))}
          <Button size="sm" variant="ghost" className="ml-auto" disabled={isFetching} onClick={() => refetch()}>
            <RefreshCw className={cn("w-4 h-4 mr-1", isFetching && "animate-spin")} /> Refresh
          </Button>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
        ) : error ? (
          <p className="text-destructive">{(error as Error).message}</p>
        ) : (
          <div className="border border-border rounded-lg overflow-x-auto bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Lab</TableHead>
                  <TableHead>Applicant</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Patient discount</TableHead>
                  <TableHead className="text-right">MyPakLabs share</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Applied</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.length === 0 ? (
                  <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                    {filter === "all" ? "No lab partner requests yet." : "No requests in this list."}
                  </TableCell></TableRow>
                ) : shown.map((application) => (
                  <TableRow key={application.id} className={application.status === "pending" ? "bg-amber-50/60" : undefined}>
                    <TableCell>
                      <p className="font-medium text-foreground">{application.labs?.name ?? application.lab_name}</p>
                      <p className="text-xs text-muted-foreground">{application.city}</p>
                    </TableCell>
                    <TableCell>
                      <p className="text-foreground">{application.applicant_name}</p>
                      <p className="text-xs text-muted-foreground">{application.phone}{application.email ? ` · ${application.email}` : ""}</p>
                    </TableCell>
                    <TableCell><Badge variant="outline">{application.kind === "existing" ? "Listed lab" : "New lab"}</Badge></TableCell>
                    <TableCell className="text-right">{application.patient_discount_percentage}%</TableCell>
                    <TableCell className="text-right">{application.share_percentage}%</TableCell>
                    <TableCell><Badge className={`${BADGE[application.status]} capitalize`}>{application.status}</Badge></TableCell>
                    <TableCell className="whitespace-nowrap">{pktDate(application.created_at)}</TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" onClick={() => open(application)}><Eye className="w-4 h-4 mr-1" /> {application.status === "pending" ? "Review & approve" : "Review"}</Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <Dialog open={!!selected} onOpenChange={(value) => !value && setSelected(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  {selected.labs?.name ?? selected.lab_name}
                  <Badge className={`${BADGE[selected.status]} capitalize`}>{selected.status}</Badge>
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div className="grid gap-2 sm:grid-cols-2 text-sm">
                  <p><span className="text-muted-foreground">Applicant: </span>{selected.applicant_name}</p>
                  <p><span className="text-muted-foreground">Role: </span>{selected.designation || "-"}</p>
                  <p><span className="text-muted-foreground">Phone: </span>{selected.phone}</p>
                  <p><span className="text-muted-foreground">Email: </span>{selected.email || "-"}</p>
                  <p><span className="text-muted-foreground">City: </span>{selected.city}</p>
                  <p><span className="text-muted-foreground">Address: </span>{selected.address || "-"}</p>
                  <p className="sm:col-span-2">
                    <span className="text-muted-foreground">Lab: </span>
                    {selected.kind === "existing"
                      ? "Already listed — control of this lab moves to the applicant on approval."
                      : selected.lab_id ? "New lab (created)." : "New lab — it is created in Labs on approval."}
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="terms-discount">Patient discount (%)</Label>
                    <Input id="terms-discount" type="number" min={0} max={90} value={terms.discount}
                      onChange={(e) => setTerms({ ...terms, discount: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="terms-share">MyPakLabs share (%)</Label>
                    <Input id="terms-share" type="number" min={0} max={90} step="0.5" value={terms.share}
                      onChange={(e) => setTerms({ ...terms, share: e.target.value })} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="terms-notes">Note for the applicant</Label>
                  <Textarea id="terms-notes" rows={2} maxLength={1000} value={terms.notes}
                    onChange={(e) => setTerms({ ...terms, notes: e.target.value })} />
                </div>

                <div className="rounded-lg border border-border bg-muted/40 p-4 max-h-72 overflow-y-auto">
                  <MouDocument
                    labName={selected.labs?.name ?? selected.lab_name}
                    representative={selected.applicant_name}
                    patientDiscount={Math.round(Number(terms.discount) || 0)}
                    platformShare={Number(terms.share) || 0}
                    signedName={selected.mou_signed_name}
                    signedOn={pktDate(selected.mou_accepted_at)}
                  />
                </div>
              </div>
              <DialogFooter className="gap-2 sm:gap-2">
                <Button variant="outline" disabled={busy} onClick={() => review("terms")}>Save percentages</Button>
                {selected.status !== "rejected" && (
                  <Button variant="destructive" disabled={busy} onClick={() => review("reject")}>
                    {selected.status === "approved" ? "Remove access" : "Reject"}
                  </Button>
                )}
                {selected.status !== "approved" && (
                  <Button disabled={busy} onClick={() => review("approve")}>
                    {busy && <Loader2 className="w-4 h-4 animate-spin mr-1" />}Approve
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
};

export default AdminLabPartners;
