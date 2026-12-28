import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { marketing, NO_STATS, pktDateTime, rate, statsOf, type Campaign, type Overview, type Stats } from "@/lib/marketing";

interface Recipient {
  id: string; email: string; name: string; city: string; role: string; status: string; delivery: string | null; error: string | null;
  sent_at: string | null; opened_at: string | null; clicked_at: string | null; clicks: number; banner_clicks: number; unsubscribed_at: string | null;
}
const result = (row: Recipient) =>
  row.unsubscribed_at ? "Unsubscribed" : row.status === "failed" ? "Failed" : row.status === "cancelled" ? "Cancelled"
    : row.delivery === "bounced" ? "Bounced" : row.delivery === "complained" ? "Marked as spam" : row.clicked_at ? "Clicked" : row.opened_at ? "Opened"
    : row.delivery === "delivered" ? "Delivered" : row.delivery === "scheduled" ? "Scheduled" : row.status === "sent" ? "Sent" : "Waiting";

const Analytics = ({ overview }: { overview: Overview }) => {
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [syncing, setSyncing] = useState(false);
  const launched = overview.campaigns.filter((campaign) => campaign.status !== "draft");
  const id = params.get("id") && launched.some((campaign) => campaign.id === params.get("id")) ? params.get("id")! : launched[0]?.id;
  const detail = useQuery({
    queryKey: ["marketing", "detail", id], enabled: Boolean(id),
    queryFn: () => marketing<{ campaign: Campaign; stats: Stats | null; recipients: Recipient[] }>({ action: "detail", id }),
  });
  if (!id) return <Card><CardContent className="py-12 text-center text-muted-foreground">Analytics appear here after your first campaign is sent.</CardContent></Card>;

  const stats = detail.data?.stats ?? NO_STATS;
  const campaign = detail.data?.campaign;
  const boxes: [string, string | number][] = [
    ["Total Recipients", stats.recipients], ["Emails Sent", stats.sent], ["Emails Delivered", stats.delivered], ["Delivery Failures", Number(stats.failed) + Number(stats.bounced)],
    ["Emails Opened", stats.opened], ["Unique Link Clicks", stats.clicked], ["Unsubscribes", stats.unsubscribed],
    ["Delivery Rate", `${rate(stats.delivered, stats.sent)}%`], ["Open Rate", `${rate(stats.opened, stats.sent)}%`], ["Click-Through Rate", `${rate(stats.clicked, stats.sent)}%`],
  ];
  const funnel = [{ name: "Recipients", value: stats.recipients }, { name: "Sent", value: stats.sent }, { name: "Opened", value: stats.opened }, { name: "Clicked", value: stats.clicked }, { name: "Unsubscribed", value: stats.unsubscribed }];
  const compare = launched.slice(0, 8).reverse().map((item) => {
    const s = statsOf(overview, item.id);
    return { name: item.name.length > 16 ? `${item.name.slice(0, 15)}…` : item.name, "Open rate %": rate(s.opened, s.sent), "Click rate %": rate(s.clicked, s.sent) };
  });
  const term = search.trim().toLowerCase();
  const rows = (detail.data?.recipients ?? []).filter((row) => !term || row.email.includes(term) || row.name.toLowerCase().includes(term));

  const sync = async () => {
    setSyncing(true);
    try {
      let after: string | null = null;
      for (let round = 0; round < 400; round++) {
        const step = await marketing<{ done: boolean; after: string | null }>({ action: "sync", id, after });
        after = step.after;
        if (step.done || !after) break;
      }
      toast.success("Delivery results updated.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Delivery results could not be updated.");
    } finally { setSyncing(false); void queryClient.invalidateQueries({ queryKey: ["marketing"] }); }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={id} onValueChange={(next) => setParams((before) => { const out = new URLSearchParams(before); out.set("id", next); return out; })}>
          <SelectTrigger className="w-full sm:w-96" aria-label="Campaign"><SelectValue /></SelectTrigger>
          <SelectContent>{launched.map((item) => <SelectItem key={item.id} value={item.id!}>{item.name}</SelectItem>)}</SelectContent>
        </Select>
        <Button variant="outline" size="sm" disabled={syncing} onClick={sync}>
          {syncing ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-1 h-4 w-4" />} Update delivery results
        </Button>
        {campaign && <span className="text-sm text-muted-foreground">{campaign.status === "scheduled" ? `Scheduled for ${pktDateTime(campaign.scheduled_at)}` : `Sent ${pktDateTime(campaign.sent_at)}`}</span>}
      </div>
      {detail.isLoading ? <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
        : detail.isError ? <p className="py-10 text-center text-sm text-destructive">The campaign results could not be loaded.</p> : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {boxes.map(([label, value]) => (
              <Card key={label}><CardContent className="p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="text-xl font-bold">{value}</p></CardContent></Card>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Opens are counted when the email's pictures load, so people whose mail app blocks pictures are not counted. "Delivered" and bounces are filled in by Update delivery results.
          </p>
          <div className="grid gap-5 xl:grid-cols-2">
            <Card><CardHeader><CardTitle className="text-base">This campaign</CardTitle></CardHeader><CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%"><BarChart data={funnel}><CartesianGrid strokeDasharray="3 3" className="stroke-muted" /><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis allowDecimals={false} tick={{ fontSize: 11 }} /><Tooltip /><Bar dataKey="value" name="People" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer>
            </CardContent></Card>
            <Card><CardHeader><CardTitle className="text-base">Campaign comparison</CardTitle></CardHeader><CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%"><BarChart data={compare}><CartesianGrid strokeDasharray="3 3" className="stroke-muted" /><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis unit="%" tick={{ fontSize: 11 }} /><Tooltip /><Legend /><Bar dataKey="Open rate %" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} /><Bar dataKey="Click rate %" fill="#f59e0b" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer>
            </CardContent></Card>
          </div>
          <Card>
            <CardHeader><CardTitle className="text-base">Link performance</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between rounded-lg border p-3"><span>{campaign?.design?.cta_text || "Button"} button → {campaign?.link?.name || campaign?.link?.url || "—"}</span><b>{stats.clicks} clicks</b></div>
              <div className="flex justify-between rounded-lg border p-3"><span>Promotional banner image</span><b>{stats.banner_clicks} clicks</b></div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex-row items-center justify-between gap-3"><CardTitle className="text-base">Recipients</CardTitle>
              <Input className="max-w-xs" placeholder="Search name or email" aria-label="Search recipients" value={search} onChange={(event) => setSearch(event.target.value)} /></CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>Category</TableHead><TableHead>Result</TableHead><TableHead className="text-right">Clicks</TableHead><TableHead>Note</TableHead></TableRow></TableHeader>
                <TableBody>
                  {rows.length === 0 ? <TableRow><TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">Nobody here.</TableCell></TableRow>
                    : rows.slice(0, 200).map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-medium">{row.name || "—"}</TableCell><TableCell className="text-sm">{row.email}</TableCell>
                      <TableCell className="text-sm capitalize">{row.role}</TableCell><TableCell><Badge variant="outline">{result(row)}</Badge></TableCell>
                      <TableCell className="text-right">{row.clicks + row.banner_clicks}</TableCell>
                      <TableCell className="max-w-64 truncate text-xs text-muted-foreground" title={row.error ?? ""}>{row.error ?? ""}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {rows.length > 200 && <p className="p-3 text-center text-xs text-muted-foreground">Showing the first 200 of {rows.length}. Search to narrow the list.</p>}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
};

export default Analytics;
