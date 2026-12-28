import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowRight, BarChart3, CheckCircle2, ClipboardList, Clock, FlaskConical, Loader2, Tags, XCircle } from "lucide-react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useMyLabApplication } from "@/hooks/useMyLab";
import { labPartner, pktDate } from "@/lib/labPartner";
import MouDocument from "@/components/lab-dashboard/MouDocument";

const BENEFITS = [
  { icon: ClipboardList, title: "Your own bookings", text: "See every booking for your lab the moment it is made, accept it and mark it completed." },
  { icon: Tags, title: "Your own prices", text: "Add tests, set the price and discount; the discounted price is worked out for you." },
  { icon: FlaskConical, title: "Branches and packages", text: "Manage your branches, timings and health packages yourself." },
  { icon: BarChart3, title: "Clear reports", text: "Patients booked, discounts availed and the share of each party in one report." },
];

const number = (value: string, max: number) => Math.min(Math.max(Number(value) || 0, 0), max);

const JoinAsLab = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, isLoading: authLoading } = useAuth();
  const { application, claimedLabIds, loading } = useMyLabApplication();

  const [form, setForm] = useState({
    applicant_name: "", phone: "", designation: "", kind: "existing" as "existing" | "new",
    lab_id: "", lab_name: "", city: "", address: "", patient_discount_percentage: "20", share_percentage: "10",
    mou_signed_name: "",
  });
  const [accepted, setAccepted] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }));

  const { data: labs = [] } = useQuery({
    queryKey: ["join-as-lab-labs"],
    queryFn: async () => {
      const { data, error } = await supabase.from("labs").select("id, name, cities").order("name").limit(1000);
      if (error) throw error;
      return data ?? [];
    },
  });
  const freeLabs = useMemo(() => labs.filter((lab) => !claimedLabIds.includes(lab.id)), [labs, claimedLabIds]);
  const chosenLab = labs.find((lab) => lab.id === form.lab_id);
  const labName = form.kind === "existing" ? chosenLab?.name ?? "" : form.lab_name.trim();
  const canApply = !application || application.status === "rejected";

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.applicant_name.trim() || form.phone.trim().length < 5 || !form.city.trim()) {
      toast.error("Please enter your name, phone number and city.");
      return;
    }
    if (form.kind === "existing" ? !form.lab_id : !form.lab_name.trim()) {
      toast.error(form.kind === "existing" ? "Please choose your lab from the list." : "Please enter your lab's name.");
      return;
    }
    if (!accepted || !form.mou_signed_name.trim()) {
      toast.error("Please type your full name and accept the MOU.");
      return;
    }
    setSaving(true);
    const { error } = await labPartner({
      action: "apply",
      data: {
        applicant_name: form.applicant_name.trim(), phone: form.phone.trim(), designation: form.designation.trim() || null,
        kind: form.kind, lab_id: form.kind === "existing" ? form.lab_id : null,
        lab_name: form.kind === "new" ? form.lab_name.trim() : null, city: form.city.trim(),
        address: form.address.trim() || null,
        patient_discount_percentage: Math.round(number(form.patient_discount_percentage, 90)),
        share_percentage: number(form.share_percentage, 90),
        mou_signed_name: form.mou_signed_name.trim(), mou_accepted: true,
      },
    });
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Your application was sent for review.");
    await queryClient.invalidateQueries({ queryKey: ["lab-partner-status"] });
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-20 pb-16">
        <section className="bg-primary/5 border-b border-border">
          <div className="container mx-auto px-4 py-10 max-w-5xl">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
                <FlaskConical className="w-6 h-6 text-primary" />
              </div>
              <h1 className="text-2xl md:text-3xl font-bold text-foreground">Join as Lab Partner</h1>
            </div>
            <p className="text-muted-foreground max-w-2xl">
              Run your lab's bookings on MyPakLabs. Claim your listed lab or add a new one, sign the MOU, and manage
              tests, prices, branches and bookings from your own Lab Dashboard.
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 mt-6">
              {BENEFITS.map((benefit) => (
                <Card key={benefit.title}>
                  <CardContent className="p-4">
                    <benefit.icon className="w-5 h-5 text-primary mb-2" />
                    <p className="font-semibold text-sm text-foreground">{benefit.title}</p>
                    <p className="text-xs text-muted-foreground mt-1">{benefit.text}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>

        <div className="container mx-auto px-4 py-8 max-w-3xl space-y-6">
          {authLoading || loading ? (
            <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
          ) : !user ? (
            <Card>
              <CardContent className="p-6 text-center space-y-3">
                <p className="text-foreground font-medium">Sign in with Google to apply as a lab partner.</p>
                <Button onClick={() => navigate("/auth", { state: { from: "/join-as-lab" } })}>
                  Sign in to apply <ArrowRight className="w-4 h-4 ml-1" />
                </Button>
              </CardContent>
            </Card>
          ) : (
            <>
              {application && (
                <Card>
                  <CardContent className="p-6 space-y-3">
                    <div className="flex items-start gap-3">
                      {application.status === "approved" ? <CheckCircle2 className="w-6 h-6 text-green-600 shrink-0" />
                        : application.status === "rejected" ? <XCircle className="w-6 h-6 text-destructive shrink-0" />
                        : <Clock className="w-6 h-6 text-amber-500 shrink-0" />}
                      <div>
                        <p className="font-semibold text-foreground">
                          {application.status === "approved" ? "Your lab is approved"
                            : application.status === "rejected" ? "Your application was not approved"
                            : "Your application is under review"}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {application.lab_name} · applied on {pktDate(application.created_at)} · patient discount{" "}
                          {application.patient_discount_percentage}% · MyPakLabs share {application.share_percentage}%
                        </p>
                        {application.admin_notes && (
                          <p className="text-sm text-muted-foreground mt-1">Note from MyPakLabs: {application.admin_notes}</p>
                        )}
                      </div>
                    </div>
                    {application.status === "approved" && (
                      <Button asChild><Link to="/lab-dashboard">Open Lab Dashboard <ArrowRight className="w-4 h-4 ml-1" /></Link></Button>
                    )}
                    {application.status === "rejected" && (
                      <p className="text-sm text-muted-foreground">You can correct your details and apply again below.</p>
                    )}
                  </CardContent>
                </Card>
              )}

              {canApply && (
                <form onSubmit={submit} className="space-y-6">
                  <Card>
                    <CardHeader><CardTitle className="text-lg">1. Your details</CardTitle></CardHeader>
                    <CardContent className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="applicant_name">Your full name *</Label>
                        <Input id="applicant_name" value={form.applicant_name} maxLength={120}
                          onChange={(e) => set({ applicant_name: e.target.value })} />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="phone">Phone number *</Label>
                        <Input id="phone" type="tel" value={form.phone} maxLength={20} placeholder="03xx xxxxxxx"
                          onChange={(e) => set({ phone: e.target.value })} />
                      </div>
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor="designation">Your role at the lab</Label>
                        <Input id="designation" value={form.designation} maxLength={80} placeholder="Owner, Manager, Director..."
                          onChange={(e) => set({ designation: e.target.value })} />
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader><CardTitle className="text-lg">2. Your lab</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
                      <RadioGroup value={form.kind} onValueChange={(value) => set({ kind: value as "existing" | "new" })}
                        className="grid gap-3 sm:grid-cols-2">
                        <Label htmlFor="kind-existing" className="flex items-start gap-3 border border-border rounded-lg p-3 cursor-pointer">
                          <RadioGroupItem id="kind-existing" value="existing" className="mt-0.5" />
                          <span>
                            <span className="block font-medium text-foreground">My lab is already listed</span>
                            <span className="block text-xs text-muted-foreground font-normal">
                              Its tests, prices and branches move to your dashboard after approval.
                            </span>
                          </span>
                        </Label>
                        <Label htmlFor="kind-new" className="flex items-start gap-3 border border-border rounded-lg p-3 cursor-pointer">
                          <RadioGroupItem id="kind-new" value="new" className="mt-0.5" />
                          <span>
                            <span className="block font-medium text-foreground">Add a new lab</span>
                            <span className="block text-xs text-muted-foreground font-normal">
                              We create the lab; you add tests, prices and branches yourself.
                            </span>
                          </span>
                        </Label>
                      </RadioGroup>

                      {form.kind === "existing" ? (
                        <div className="space-y-1.5">
                          <Label>Choose your lab *</Label>
                          <Select value={form.lab_id} onValueChange={(value) => set({ lab_id: value })}>
                            <SelectTrigger><SelectValue placeholder="Select a listed lab" /></SelectTrigger>
                            <SelectContent className="max-h-72">
                              {freeLabs.map((lab) => (<SelectItem key={lab.id} value={lab.id}>{lab.name}</SelectItem>))}
                            </SelectContent>
                          </Select>
                          <p className="text-xs text-muted-foreground">Labs that already have a partner account are not shown.</p>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <Label htmlFor="lab_name">Lab name *</Label>
                          <Input id="lab_name" value={form.lab_name} maxLength={200} onChange={(e) => set({ lab_name: e.target.value })} />
                        </div>
                      )}
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="city">City *</Label>
                          <Input id="city" value={form.city} maxLength={80} onChange={(e) => set({ city: e.target.value })} />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="address">Main branch address</Label>
                          <Input id="address" value={form.address} maxLength={400} onChange={(e) => set({ address: e.target.value })} />
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader><CardTitle className="text-lg">3. Percentages and MOU</CardTitle></CardHeader>
                    <CardContent className="space-y-4">
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="patient_discount">Discount for patients (%) *</Label>
                          <Input id="patient_discount" type="number" min={0} max={90} value={form.patient_discount_percentage}
                            onChange={(e) => set({ patient_discount_percentage: e.target.value })} />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="share">MyPakLabs share of each booking (%) *</Label>
                          <Input id="share" type="number" min={0} max={90} step="0.5" value={form.share_percentage}
                            onChange={(e) => set({ share_percentage: e.target.value })} />
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        These are your proposed percentages. MyPakLabs confirms the final percentages when it approves your lab.
                      </p>
                      <div className="rounded-lg border border-border bg-muted/40 p-4 max-h-80 overflow-y-auto">
                        <MouDocument
                          labName={labName}
                          representative={form.applicant_name.trim()}
                          patientDiscount={Math.round(number(form.patient_discount_percentage, 90))}
                          platformShare={number(form.share_percentage, 90)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="mou_signed_name">Type your full name to sign *</Label>
                        <Input id="mou_signed_name" value={form.mou_signed_name} maxLength={120}
                          onChange={(e) => set({ mou_signed_name: e.target.value })} />
                      </div>
                      <div className="flex items-start gap-2">
                        <Checkbox id="mou_accept" checked={accepted} onCheckedChange={(value) => setAccepted(value === true)} className="mt-0.5" />
                        <Label htmlFor="mou_accept" className="text-sm font-normal leading-snug">
                          I am authorised to sign for this lab and I accept this Memorandum of Understanding with MyPakLabs.
                        </Label>
                      </div>
                    </CardContent>
                  </Card>

                  <Button type="submit" size="lg" className="w-full" disabled={saving}>
                    {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                    Submit application
                  </Button>
                </form>
              )}
            </>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default JoinAsLab;
