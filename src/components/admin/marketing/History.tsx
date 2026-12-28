import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Campaign, Overview, Role } from "@/lib/marketing";
import CampaignTable from "./CampaignTable";

const targets = (campaign: Campaign, role: Role) => campaign.audience?.mode !== "all" && (campaign.audience?.roles ?? []).includes(role);
const FILTERS: { id: string; label: string; test: (campaign: Campaign) => boolean }[] = [
  { id: "all", label: "All Campaigns", test: () => true },
  { id: "general", label: "General Promotions", test: (c) => c.audience?.mode === "all" || c.type === "General Promotion" },
  { id: "doctor", label: "Doctor Campaigns", test: (c) => targets(c, "doctor") || c.type === "Doctor Promotion" },
  { id: "nurse", label: "Nurse Campaigns", test: (c) => targets(c, "nurse") || c.type === "Nurse Promotion" },
  { id: "pharmacy", label: "Pharmacy Campaigns", test: (c) => targets(c, "pharmacy") || c.type === "Pharmacy Promotion" },
  { id: "lab", label: "Laboratory Campaigns", test: (c) => targets(c, "lab") || c.type === "Laboratory Promotion" },
  { id: "customer", label: "Customer Campaigns", test: (c) => targets(c, "customer") },
  { id: "scheduled", label: "Scheduled", test: (c) => c.status === "scheduled" },
  { id: "drafts", label: "Drafts", test: (c) => c.status === "draft" },
  { id: "completed", label: "Completed", test: (c) => c.status === "sent" },
];

const History = ({ overview, go }: { overview: Overview; go: (tab: string, extra?: Record<string, string>) => void }) => {
  const [params, setParams] = useSearchParams();
  const filter = FILTERS.find((item) => item.id === params.get("filter")) ?? FILTERS[0];
  const scheduled = overview.campaigns.filter((campaign) => campaign.status === "scheduled");
  return (
    <div className="space-y-5">
      {scheduled.length > 0 && filter.id !== "scheduled" && (
        <Card className="border-amber-300">
          <CardHeader><CardTitle className="text-base">Scheduled campaigns</CardTitle></CardHeader>
          <CardContent className="p-0"><CampaignTable overview={overview} campaigns={scheduled} go={go} showSubject /></CardContent>
        </Card>
      )}
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <Button key={item.id} size="sm" variant={item.id === filter.id ? "default" : "outline"}
            onClick={() => setParams((before) => { const out = new URLSearchParams(before); out.set("filter", item.id); return out; })}>
            {item.label} ({overview.campaigns.filter(item.test).length})
          </Button>
        ))}
      </div>
      <Card><CardContent className="p-0"><CampaignTable overview={overview} campaigns={overview.campaigns.filter(filter.test)} go={go} showSubject /></CardContent></Card>
    </div>
  );
};

export default History;
