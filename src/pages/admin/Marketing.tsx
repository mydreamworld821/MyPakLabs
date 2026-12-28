import { useSearchParams } from "react-router-dom";
import { BarChart3, History as HistoryIcon, LayoutDashboard, LayoutTemplate, Loader2, Megaphone, PlusCircle, Settings, UserMinus, Users } from "lucide-react";
import AdminLayout from "@/components/admin/AdminLayout";
import Analytics from "@/components/admin/marketing/Analytics";
import AudiencePicker from "@/components/admin/marketing/AudiencePicker";
import Builder from "@/components/admin/marketing/Builder";
import Dashboard from "@/components/admin/marketing/Dashboard";
import History from "@/components/admin/marketing/History";
import SettingsTab from "@/components/admin/marketing/SettingsTab";
import Templates from "@/components/admin/marketing/Templates";
import Unsubscribes from "@/components/admin/marketing/Unsubscribes";
import { Button } from "@/components/ui/button";
import { useAudience, useOverview } from "@/lib/marketing";

export const MARKETING_TABS = [
  { id: "campaigns", label: "Email Campaigns", icon: LayoutDashboard, about: "Totals, charts and your recent campaigns." },
  { id: "create", label: "Create New Campaign", icon: PlusCircle, about: "Build a promotional email step by step and send it." },
  { id: "templates", label: "Campaign Templates", icon: LayoutTemplate, about: "Ready-made emails you can start from." },
  { id: "audience", label: "Audience Management", icon: Users, about: "Everyone who can receive promotional emails, by category." },
  { id: "history", label: "Campaign History", icon: HistoryIcon, about: "Every draft, scheduled and sent campaign." },
  { id: "analytics", label: "Email Analytics", icon: BarChart3, about: "Opens, clicks and results of each campaign." },
  { id: "unsubscribes", label: "Unsubscribe Management", icon: UserMinus, about: "People who must not get promotional emails." },
  { id: "settings", label: "Marketing Settings", icon: Settings, about: "Default sender, footer, button and links." },
] as const;

const AdminMarketing = () => {
  const [params, setParams] = useSearchParams();
  const tab = MARKETING_TABS.find((item) => item.id === params.get("tab")) ?? MARKETING_TABS[0];
  const overview = useOverview();
  const audience = useAudience();
  // Moving to another section starts from a clean address, keeping only what that section needs.
  const go = (next: string, extra: Record<string, string> = {}) => setParams({ tab: next, ...extra });

  return (
    <AdminLayout>
      <div className="space-y-5">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold"><Megaphone className="h-6 w-6 text-primary" /> Marketing &amp; Notifications</h1>
          <p className="text-sm text-muted-foreground">{tab.label} — {tab.about}</p>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {MARKETING_TABS.map((item) => (
            <Button key={item.id} size="sm" variant={item.id === tab.id ? "default" : "outline"} className="shrink-0" onClick={() => go(item.id)}>
              <item.icon className="mr-1 h-4 w-4" /> {item.label}
            </Button>
          ))}
        </div>
        {overview.isLoading ? (
          <div className="flex justify-center py-20"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div>
        ) : overview.isError || !overview.data ? (
          <p className="py-16 text-center text-sm text-destructive">Marketing could not be loaded. {overview.error instanceof Error ? overview.error.message : ""}</p>
        ) : (
          <>
            {tab.id === "campaigns" && <Dashboard overview={overview.data} audience={audience.data} go={go} />}
            {tab.id === "create" && <Builder overview={overview.data} onFinished={(id) => go("analytics", { id })} />}
            {tab.id === "templates" && <Templates settings={overview.data.settings} go={go} />}
            {tab.id === "audience" && (
              audience.isError ? <p className="py-16 text-center text-sm text-destructive">The audience could not be loaded.</p>
                : <AudiencePicker data={audience.data} loading={audience.isLoading} value={{ mode: "all", roles: [], emails: null }} />
            )}
            {tab.id === "history" && <History overview={overview.data} go={go} />}
            {tab.id === "analytics" && <Analytics overview={overview.data} />}
            {tab.id === "unsubscribes" && <Unsubscribes />}
            {tab.id === "settings" && <SettingsTab overview={overview.data} />}
          </>
        )}
      </div>
    </AdminLayout>
  );
};

export default AdminMarketing;
