import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BarChart3, Copy, Loader2, Pencil, Play, RotateCcw, Trash2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { audienceLabel, marketing, pktDateTime, rate, ROLE_LABEL, sendUntilDone, statsOf, type Campaign, type Overview } from "@/lib/marketing";

export const STATUS_STYLE: Record<string, string> = {
  draft: "bg-slate-100 text-slate-700", sending: "bg-blue-100 text-blue-700", scheduled: "bg-amber-100 text-amber-800",
  sent: "bg-green-100 text-green-700", cancelled: "bg-red-100 text-red-700",
};
export const STATUS_LABEL: Record<string, string> = { draft: "Draft", sending: "Sending", scheduled: "Scheduled", sent: "Completed", cancelled: "Cancelled" };

/** The campaign list used on the dashboard and in the history, with every action a campaign allows. */
const CampaignTable = ({ overview, campaigns, go, showSubject = false }: {
  overview: Overview; campaigns: Campaign[]; showSubject?: boolean;
  go: (tab: string, extra?: Record<string, string>) => void;
}) => {
  const queryClient = useQueryClient();
  const [working, setWorking] = useState<string | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["marketing"] });
  const act = async (id: string, work: () => Promise<void>) => {
    setWorking(id);
    try { await work(); } catch (error) { toast.error(error instanceof Error ? error.message : "That did not work. Please try again."); }
    finally { setWorking(null); void refresh(); }
  };
  const keepSending = (id: string) => act(id, async () => {
    const result = await sendUntilDone(id, () => undefined);
    if (result.done) toast.success("All emails of this campaign were sent."); else toast.error(`Sending paused: ${result.note}`);
  });

  if (!campaigns.length) return <p className="py-10 text-center text-sm text-muted-foreground">No campaigns here yet.</p>;
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Campaign Name</TableHead><TableHead>Campaign Type</TableHead>{showSubject && <TableHead>Email Subject</TableHead>}
            <TableHead>Target Audience</TableHead><TableHead className="text-right">Recipients</TableHead><TableHead>Sent Date</TableHead>
            <TableHead>Delivery Status</TableHead><TableHead className="text-right">Open Rate</TableHead><TableHead className="text-right">Click Rate</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {campaigns.map((campaign) => {
            const id = campaign.id!;
            const stats = statsOf(overview, id);
            const status = campaign.status ?? "draft";
            const busy = working === id;
            return (
              <TableRow key={id}>
                <TableCell className="font-medium">{campaign.name}</TableCell>
                <TableCell className="text-sm">{campaign.type}</TableCell>
                {showSubject && <TableCell className="max-w-56 truncate text-sm">{campaign.subject || "—"}</TableCell>}
                <TableCell className="text-sm">{audienceLabel(campaign.audience, ROLE_LABEL)}</TableCell>
                <TableCell className="text-right">{stats.recipients || "—"}</TableCell>
                <TableCell className="whitespace-nowrap text-sm">
                  {status === "scheduled" ? `Scheduled: ${pktDateTime(campaign.scheduled_at)}` : pktDateTime(campaign.sent_at)}
                </TableCell>
                <TableCell>
                  <Badge className={`${STATUS_STYLE[status]} hover:${STATUS_STYLE[status]}`}>{STATUS_LABEL[status]}</Badge>
                  {stats.failed > 0 && <span className="ml-1 text-xs text-destructive">{stats.failed} failed</span>}
                </TableCell>
                <TableCell className="text-right">{stats.sent ? `${rate(stats.opened, stats.sent)}%` : "—"}</TableCell>
                <TableCell className="text-right">{stats.sent ? `${rate(stats.clicked, stats.sent)}%` : "—"}</TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    {busy && <Loader2 className="h-4 w-4 animate-spin self-center text-primary" />}
                    {status !== "draft" && (
                      <Button variant="ghost" size="icon" className="h-8 w-8" title="View analytics" aria-label={`View analytics of ${campaign.name}`} onClick={() => go("analytics", { id })}><BarChart3 className="h-4 w-4" /></Button>
                    )}
                    <Button variant="ghost" size="icon" className="h-8 w-8" title="Duplicate" aria-label={`Duplicate ${campaign.name}`} onClick={() => go("create", { copy: id })}><Copy className="h-4 w-4" /></Button>
                    {status === "draft" && (
                      <Button variant="ghost" size="icon" className="h-8 w-8" title="Edit draft" aria-label={`Edit draft ${campaign.name}`} onClick={() => go("create", { id })}><Pencil className="h-4 w-4" /></Button>
                    )}
                    {status === "sending" && (
                      <Button variant="ghost" size="icon" className="h-8 w-8" title="Continue sending" aria-label={`Continue sending ${campaign.name}`} disabled={busy} onClick={() => keepSending(id)}><Play className="h-4 w-4" /></Button>
                    )}
                    {status === "sent" && stats.failed > 0 && (
                      <Button variant="ghost" size="icon" className="h-8 w-8" title="Retry failed emails" aria-label={`Retry failed emails of ${campaign.name}`} disabled={busy}
                        onClick={() => act(id, async () => { await marketing({ action: "retryFailed", id }); const result = await sendUntilDone(id, () => undefined); if (result.done) toast.success("Failed emails were sent again."); else toast.error(`Sending paused: ${result.note}`); })}><RotateCcw className="h-4 w-4" /></Button>
                    )}
                    {(status === "scheduled" || status === "sending") && (
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" title="Cancel campaign" aria-label={`Cancel ${campaign.name}`} disabled={busy}
                        onClick={() => window.confirm(`Cancel "${campaign.name}"? Emails not sent yet will be stopped.`) && act(id, async () => {
                          for (let round = 0; round < 500; round++) {
                            const result = await marketing<{ done: boolean; tooLate: boolean; kept: number }>({ action: "cancel", id });
                            if (result.tooLate) { toast.error("It is too late to cancel; the emails are already going out."); return; }
                            if (result.done) { toast.success("Campaign cancelled."); return; }
                          }
                        })}><XCircle className="h-4 w-4" /></Button>
                    )}
                    {(status === "draft" || status === "cancelled") && (
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" title="Delete" aria-label={`Delete ${campaign.name}`} disabled={busy}
                        onClick={() => window.confirm(`Delete "${campaign.name}"?`) && act(id, async () => { await marketing({ action: "remove", id }); toast.success("Campaign deleted."); })}><Trash2 className="h-4 w-4" /></Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
};

export default CampaignTable;
