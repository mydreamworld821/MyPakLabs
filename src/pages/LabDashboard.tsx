import { useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BarChart3, Building2, ClipboardList, ExternalLink, FileSignature, FlaskConical, Home, Loader2, Package, Printer } from "lucide-react";
import Navbar from "@/components/layout/Navbar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/contexts/AuthContext";
import { fdb } from "@/lib/firestoreDb";
import { labPartnerOrThrow, pktDate, type LabApplication, type LabTestRow } from "@/lib/labPartner";
import BookingsTab, { type LabOrder } from "@/components/lab-dashboard/BookingsTab";
import TestsTab from "@/components/lab-dashboard/TestsTab";
import PackagesTab, { type LabPackage } from "@/components/lab-dashboard/PackagesTab";
import ProfileTab from "@/components/lab-dashboard/ProfileTab";
import HomeCollectionTab from "@/components/lab-dashboard/HomeCollectionTab";
import ReportTab from "@/components/lab-dashboard/ReportTab";
import MouDocument from "@/components/lab-dashboard/MouDocument";

const TABS = [
  { value: "bookings", label: "Bookings", icon: ClipboardList },
  { value: "home", label: "Home Collection", icon: Home },
  { value: "tests", label: "Tests", icon: FlaskConical },
  { value: "packages", label: "Health Packages", icon: Package },
  { value: "lab", label: "Lab & Branches", icon: Building2 },
  { value: "report", label: "Report", icon: BarChart3 },
  { value: "mou", label: "MOU", icon: FileSignature },
];

const LabDashboard = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, isLoading: authLoading } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((item) => item.value === params.get("tab")) ? params.get("tab")! : "bookings";

  useEffect(() => {
    if (!authLoading && !user) navigate("/auth", { state: { from: "/lab-dashboard" } });
  }, [authLoading, user, navigate]);

  const { data, isLoading, error } = useQuery({
    queryKey: ["lab-dashboard", user?.id],
    enabled: !!user,
    queryFn: () => labPartnerOrThrow({ action: "get" }) as Promise<{
      application: LabApplication | null; lab: Record<string, any> | null; tests?: LabTestRow[]; packages?: LabPackage[];
    }>,
  });
  const lab = data?.lab ?? null;
  const application = data?.application ?? null;

  const { data: orders = [], isLoading: ordersLoading } = useQuery({
    queryKey: ["lab-orders", lab?.id],
    enabled: !!lab?.id,
    queryFn: async () => {
      const { data: rows, error: ordersError } = await fdb.from("orders").select("*").eq("lab_id", lab!.id).order("created_at", { ascending: false });
      if (ordersError) throw ordersError;
      return (rows ?? []) as LabOrder[];
    },
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["lab-dashboard", user?.id] });
  const pending = orders.filter((order) => order.status === "pending").length;

  return (
    <div className="min-h-screen bg-background">
      <div className="print:hidden"><Navbar /></div>
      <main className="pt-20 pb-16 print:pt-0">
        <div className="container mx-auto px-4 max-w-6xl">
          {authLoading || isLoading ? (
            <div className="flex justify-center py-24"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
          ) : error ? (
            <Card><CardContent className="p-8 text-center text-muted-foreground">{(error as Error).message}</CardContent></Card>
          ) : !lab || !application ? (
            <Card>
              <CardContent className="p-8 text-center space-y-3">
                <FlaskConical className="w-10 h-10 text-primary mx-auto" />
                <p className="font-semibold text-foreground">
                  {application?.status === "pending" ? "Your lab application is under review"
                    : application?.status === "rejected" ? "Your lab application was not approved"
                    : "You don't have a lab dashboard yet"}
                </p>
                <p className="text-sm text-muted-foreground">
                  {application?.status === "pending"
                    ? "Your Lab Dashboard opens here as soon as MyPakLabs approves it."
                    : "Apply as a lab partner to manage your lab's tests, prices and bookings."}
                </p>
                <Button asChild><Link to="/join-as-lab">{application ? "View application" : "Join as Lab Partner"}</Link></Button>
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 py-4 print:hidden">
                <div className="flex items-center gap-3">
                  {lab.logo_url ? (
                    <img src={lab.logo_url} alt={`${lab.name} logo`} className="w-12 h-12 rounded-lg object-contain border border-border bg-card" />
                  ) : (
                    <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center"><FlaskConical className="w-6 h-6 text-primary" /></div>
                  )}
                  <div>
                    <h1 className="text-xl font-bold text-foreground">{lab.name}</h1>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span>Lab Dashboard</span>
                      <Badge variant={lab.is_active ? "default" : "secondary"}>{lab.is_active ? "Live" : "Offline"}</Badge>
                      <span>MyPakLabs share {application.share_percentage}%</span>
                    </div>
                  </div>
                </div>
                <Button asChild variant="outline" size="sm">
                  <Link to={`/lab/${lab.slug}`}><ExternalLink className="w-4 h-4 mr-1" /> View public page</Link>
                </Button>
              </div>
              {!lab.is_active && (
                <p className="text-sm text-muted-foreground mb-3 print:hidden">
                  Your lab is offline and hidden from patients. Only MyPakLabs can switch it back to Live.
                </p>
              )}

              <Tabs value={tab} onValueChange={(value) => setParams((prev) => { const next = new URLSearchParams(prev); next.set("tab", value); return next; })}>
                <TabsList className="flex flex-wrap h-auto justify-start print:hidden">
                  {TABS.map((item) => (
                    <TabsTrigger key={item.value} value={item.value} className="gap-1.5">
                      <item.icon className="w-4 h-4" /> {item.label}
                      {item.value === "bookings" && pending > 0 && <Badge className="ml-1 h-5 px-1.5">{pending}</Badge>}
                    </TabsTrigger>
                  ))}
                </TabsList>

                <TabsContent value="bookings" className="mt-4">
                  <BookingsTab labId={lab.id} labName={lab.name ?? "Lab"} orders={orders} loading={ordersLoading} />
                </TabsContent>
                <TabsContent value="home" className="mt-4">
                  <HomeCollectionTab key={lab.updated_at} lab={lab} orders={orders} onChanged={refresh} />
                </TabsContent>
                <TabsContent value="tests" className="mt-4">
                  <TestsTab tests={data?.tests ?? []} labName={lab.name ?? ""} defaultDiscount={Number(lab.discount_percentage) || 0} onChanged={refresh} />
                </TabsContent>
                <TabsContent value="packages" className="mt-4">
                  <PackagesTab packages={data?.packages ?? []} onChanged={refresh} />
                </TabsContent>
                <TabsContent value="lab" className="mt-4">
                  <ProfileTab key={lab.updated_at} lab={lab} uid={user!.id} onChanged={refresh} />
                </TabsContent>
                <TabsContent value="report" className="mt-4">
                  <ReportTab orders={orders} labName={lab.name} sharePercentage={Number(application.share_percentage) || 0} />
                </TabsContent>
                <TabsContent value="mou" className="mt-4">
                  <Card>
                    <CardContent className="p-6 space-y-4">
                      <MouDocument
                        labName={lab.name}
                        representative={application.applicant_name}
                        patientDiscount={application.patient_discount_percentage}
                        platformShare={Number(application.share_percentage) || 0}
                        signedName={application.mou_signed_name}
                        signedOn={pktDate(application.mou_accepted_at)}
                      />
                      <p className="text-xs text-muted-foreground">
                        Approved by MyPakLabs on {pktDate(application.reviewed_at)}. The percentages shown are the ones MyPakLabs confirmed.
                      </p>
                      <Button variant="outline" onClick={() => window.print()} className="print:hidden"><Printer className="w-4 h-4 mr-1" /> Print MOU</Button>
                    </CardContent>
                  </Card>
                </TabsContent>
              </Tabs>
            </>
          )}
        </div>
      </main>
    </div>
  );
};

export default LabDashboard;
