import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, CheckCircle2, MailCheck, MailOpen, MousePointerClick, Send, UserMinus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { pktDateTime, rate, statsOf, type AudienceData, type Overview } from "@/lib/marketing";
import CampaignTable from "./CampaignTable";

const short = (name: string) => (name.length > 16 ? `${name.slice(0, 15)}…` : name);

const Dashboard = ({ overview, audience, go }: {
  overview: Overview; audience?: AudienceData; go: (tab: string, extra?: Record<string, string>) => void;
}) => {
  const launched = overview.campaigns.filter((campaign) => campaign.status === "sent" || campaign.status === "sending");
  const sum = (key: "sent" | "opened" | "clicked" | "failed" | "delivered") => overview.stats.reduce((total, row) => total + Number(row[key] ?? 0), 0);
  const cards = [
    { label: "Total Registered Users", value: audience?.counts.registered ?? "…", icon: Users },
    { label: "Eligible Email Recipients", value: audience?.counts.eligible ?? "…", icon: MailCheck },
    { label: "Total Campaigns Sent", value: overview.campaigns.filter((campaign) => campaign.status === "sent").length, icon: Send },
    { label: "Total Emails Sent", value: sum("sent"), icon: CheckCircle2 },
    { label: "Total Emails Opened", value: sum("opened"), icon: MailOpen },
    { label: "Total Links Clicked", value: sum("clicked"), icon: MousePointerClick },
    { label: "Failed Emails", value: sum("failed"), icon: AlertTriangle },
    { label: "Unsubscribed Users", value: overview.unsubscribed, icon: UserMinus },
  ];
  const chart = launched.slice(0, 8).reverse().map((campaign) => {
    const stats = statsOf(overview, campaign.id);
    return {
      name: short(campaign.name), Sent: stats.sent, Opened: stats.opened, Clicked: stats.clicked,
      "Open rate %": rate(stats.opened, stats.sent), "Click rate %": rate(stats.clicked, stats.sent),
    };
  });
  const best = launched
    .map((campaign) => ({ campaign, stats: statsOf(overview, campaign.id) }))
    .filter((item) => item.stats.sent > 0)
    .sort((a, b) => rate(b.stats.opened, b.stats.sent) - rate(a.stats.opened, a.stats.sent)).slice(0, 3);
  const recent = [...overview.campaigns].sort((a, b) => (b.updated_at ?? "").localeCompare(a.updated_at ?? "")).slice(0, 5);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map(({ label, value, icon: Icon }) => (
          <Card key={label}>
            <CardContent className="flex items-center gap-3 p-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon className="h-5 w-5" /></div>
              <div><p className="text-xs text-muted-foreground">{label}</p><p className="text-xl font-bold">{value}</p></div>
            </CardContent>
          </Card>
        ))}
      </div>

      {chart.length === 0 ? (
        <Card><CardContent className="space-y-3 py-10 text-center">
          <p className="text-muted-foreground">No campaign has been sent yet. Charts appear here after your first campaign.</p>
          <Button onClick={() => go("create")}>Create your first campaign</Button>
        </CardContent></Card>
      ) : (
        <div className="grid gap-5 xl:grid-cols-2">
          <Card>
            <CardHeader><CardTitle className="text-base">Email delivery and campaign comparison</CardTitle></CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart}><CartesianGrid strokeDasharray="3 3" className="stroke-muted" /><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis allowDecimals={false} tick={{ fontSize: 11 }} /><Tooltip /><Legend />
                  <Bar dataKey="Sent" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} /><Bar dataKey="Opened" fill="#0b3b5a" radius={[4, 4, 0, 0]} /><Bar dataKey="Clicked" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">Open rate and click-through rate</CardTitle></CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chart}><CartesianGrid strokeDasharray="3 3" className="stroke-muted" /><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis unit="%" tick={{ fontSize: 11 }} /><Tooltip /><Legend />
                  <Line type="monotone" dataKey="Open rate %" stroke="hsl(var(--primary))" strokeWidth={2} /><Line type="monotone" dataKey="Click rate %" stroke="#f59e0b" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">Recent campaign activity</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {recent.length === 0 ? <p className="text-sm text-muted-foreground">Nothing yet.</p> : recent.map((campaign) => (
              <div key={campaign.id} className="flex items-center justify-between gap-3 rounded-lg border p-2 text-sm">
                <span className="font-medium">{campaign.name}</span>
                <span className="text-xs text-muted-foreground">{campaign.status === "draft" ? "Draft saved" : campaign.status === "scheduled" ? "Scheduled" : campaign.status === "cancelled" ? "Cancelled" : "Sent"} · {pktDateTime(campaign.updated_at)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Most successful campaigns</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {best.length === 0 ? <p className="text-sm text-muted-foreground">Appears after a campaign is sent.</p> : best.map(({ campaign, stats }) => (
              <div key={campaign.id} className="flex items-center justify-between gap-3 rounded-lg border p-2 text-sm">
                <span className="font-medium">{campaign.name}</span>
                <span className="text-xs text-muted-foreground">{rate(stats.opened, stats.sent)}% opened · {rate(stats.clicked, stats.sent)}% clicked</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between"><CardTitle className="text-base">Recent campaigns</CardTitle>
          <Button variant="outline" size="sm" onClick={() => go("history")}>View all</Button></CardHeader>
        <CardContent className="p-0"><CampaignTable overview={overview} campaigns={overview.campaigns.slice(0, 8)} go={go} /></CardContent>
      </Card>
    </div>
  );
};

export default Dashboard;
