import { invokeFunction } from "@/lib/invokeFunction";
import { useState, useEffect, useRef } from "react";
import { useNavigate, Link } from "react-router-dom";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { readOffer, watchNurseJobs } from "@/lib/emergencyStore";
import { useAuth } from "@/contexts/AuthContext";
import { useNotifications } from "@/contexts/NotificationContext";
import { sendAdminEmailNotification } from "@/utils/adminNotifications";
import { toast } from "sonner";
import { 
  Heart, 
  User, 
  Calendar, 
  Clock,
  MapPin,
  Phone,
  Star,
  Edit,
  Eye,
  CheckCircle,
  XCircle,
  Loader2,
  ExternalLink,
  AlertCircle,
  MessageSquare,
  AlertTriangle,
  Bell,
  BellOff,
  Wallet,
  CalendarPlus,
  CalendarOff,
  Trash2,
  Camera,
  FileText,
  Navigation
} from "lucide-react";
import { useNurseWallet } from "@/hooks/useNurseWallet";
import { NurseWalletCard } from "@/components/nurse/NurseWalletCard";
import { NurseWalletTransactions } from "@/components/nurse/NurseWalletTransactions";
import { NurseCommissionPaymentSection } from "@/components/nurse/NurseCommissionPayment";
import { format } from "date-fns";
import { useQueryClient } from "@tanstack/react-query";
import { fdb, watchRows } from "@/lib/firestoreDb";
import { nurseSelf } from "@/lib/nurseSelf";
import { changeProviderPhoto, defaultProviderPhoto } from "@/lib/providerPhoto";
import { fileUrl } from "@/lib/firebaseFiles";
import { bookedServices, mapsLink } from "@/lib/visitDetails";
import { dueReminders, googleCalendarUrl, visitDay, visitStart, pakistanToday, availableVisitTimes, SLOT_LENGTHS, slotLength, slotTimes, overlapsBooked, leaveList, leaveOn, leaveLabel, type Leave } from "@/lib/visits";
import { playNotificationSound } from "@/utils/notificationSound";

interface Nurse {
  id: string;
  full_name: string;
  photo_url: string | null;
  qualification: string;
  experience_years: number;
  city: string;
  area_of_service: string | null;
  home_visit_radius: number | null;
  phone: string;
  email: string;
  services_offered: string[];
  available_days: string[];
  available_shifts: string[];
  emergency_available: boolean;
  per_visit_fee: number;
  per_hour_fee: number | null;
  monthly_package_fee: number | null;
  fee_negotiable: boolean;
  languages_spoken: string[];
  certifications: string[];
  rating: number;
  review_count: number;
  status: string;
}

interface Booking {
  id: string;
  patient_id?: string | null;
  patient_name: string;
  patient_phone: string;
  patient_address: string | null;
  patient_lat?: number | null;
  patient_lng?: number | null;
  service_needed: string;
  services_needed?: string[] | null;
  prescription_path?: string | null;
  prescription_name?: string | null;
  preferred_date: string;
  preferred_time: string;
  notes: string | null;
  status: string;
  nurse_notes: string | null;
  created_at: string;
  unique_id?: string | null;
  group_id?: string | null;
  visit_number?: number;
  total_visits?: number;
  offered_price?: number;
  offer_total?: number;
}

interface ActiveEmergencyJob {
  id: string;
  patient_name: string;
  patient_phone: string;
  city: string | null;
  location_address: string | null;
  house_address: string | null;
  services_needed: string[];
  urgency: string;
  status: string;
  created_at: string;
  offer: {
    offered_price: number;
    eta_minutes: number;
  } | null;
}

const DAYS_OF_WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const SHIFTS = ["Morning", "Evening", "Night"];
const SERVICES = [
  "Injection (IM / IV)",
  "IV Cannula Insertion",
  "IV Medication Administration",
  "Wound Dressing",
  "Diabetic Foot Care",
  "Catheterization",
  "NG Tube Insertion",
  "Tracheostomy Care",
  "Oxygen Therapy",
  "Nebulization",
  "Blood Pressure Monitoring",
  "Blood Sugar Monitoring",
  "Post-operative Care",
  "Elderly Care",
  "Infection Control Care",
  "Bedridden Patient Care",
  "Medication Administration at Home"
];

// Notification Toggle Button Component
const NotificationToggleButton = () => {
  const { notificationPermission, requestNotificationPermission } = useNotifications();
  const [requesting, setRequesting] = useState(false);

  const handleClick = async () => {
    if (notificationPermission === 'granted') {
      toast.info("Notifications are already enabled");
      return;
    }
    setRequesting(true);
    await requestNotificationPermission();
    setRequesting(false);
  };

  if (notificationPermission === 'granted') {
    return (
      <Button size="sm" variant="outline" className="gap-2 text-green-600 border-green-200">
        <Bell className="w-4 h-4" />
        Alerts On
      </Button>
    );
  }

  return (
    <Button 
      size="sm" 
      variant="outline" 
      className="gap-2" 
      onClick={handleClick}
      disabled={requesting}
    >
      {requesting ? (
        <Loader2 className="w-4 h-4 animate-spin" />
      ) : (
        <BellOff className="w-4 h-4" />
      )}
      Enable Alerts
    </Button>
  );
};

// Nurse Wallet Section Component
const NurseWalletSection = () => {
  const { wallet, transactions, commissionPayments, commissionSettings, isLoading, submitPayment } = useNurseWallet();
  
  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-rose-600" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <NurseWalletCard wallet={wallet} settings={commissionSettings} />
      <NurseWalletTransactions transactions={transactions} />
      <NurseCommissionPaymentSection
        wallet={wallet}
        payments={commissionPayments}
        onSubmitPayment={(data) => submitPayment.mutateAsync(data)}
        isSubmitting={submitPayment.isPending}
      />
    </div>
  );
};

/** Visits booked together share a group; older single bookings stand alone. */
const groupKey = (booking: { id: string; group_id?: string | null }) => booking.group_id || booking.id;

const calendarLink = (booking: any) =>
  googleCalendarUrl({
    title: `Home visit: ${booking.patient_name} (${booking.service_needed})`,
    date: booking.preferred_date,
    time: booking.preferred_time,
    minutes: booking.duration_minutes,
    details: `Patient: ${booking.patient_name}\nPhone: ${booking.patient_phone}${booking.notes ? `\nNotes: ${booking.notes}` : ""}${booking.unique_id ? `\nBooking: ${booking.unique_id}` : ""}`,
    location: booking.patient_address || undefined,
  });

const NurseDashboard = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [nurse, setNurse] = useState<Nurse | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [activeJobs, setActiveJobs] = useState<ActiveEmergencyJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState("availability");
  const [scheduleDate, setScheduleDate] = useState(pakistanToday());
  const [leaveDraft, setLeaveDraft] = useState<Leave>({ from: "", to: "", reason: "" });
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [bookingNotes, setBookingNotes] = useState("");
  const [busyGroup, setBusyGroup] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const queryClient = useQueryClient();
  const knownRequests = useRef<Set<string> | null>(null);
  
  // Editable form data
  const [formData, setFormData] = useState({
    phone: "",
    area_of_service: "",
    home_visit_radius: "",
    services_offered: [] as string[],
    available_days: [] as string[],
    available_shifts: [] as string[],
    slot_minutes: 60,
    leave_days: [] as Leave[],
    emergency_available: false,
    per_visit_fee: "",
    per_hour_fee: "",
    monthly_package_fee: "",
    fee_negotiable: true,
  });

  useEffect(() => {
    if (!user) {
      navigate("/auth", { state: { from: "/nurse-dashboard" } });
      return;
    }
    fetchNurseProfile();
    fetchBookings();
  }, [user, navigate]);

  // A nurse without a picture starts with the one from My Profile.
  const nurseId = nurse?.id;
  const hasPhoto = Boolean(nurse?.photo_url);
  useEffect(() => {
    if (!nurseId || hasPhoto) return;
    let active = true;
    defaultProviderPhoto("nurse").then((url) => {
      if (active && url) setNurse((prev) => (prev && !prev.photo_url ? { ...prev, photo_url: url } : prev));
    });
    return () => { active = false; };
  }, [nurseId, hasPhoto]);

  const handlePhotoUpload = async (file: File) => {
    if (!user || !nurse) return;
    setUploadingPhoto(true);
    try {
      const url = await changeProviderPhoto("nurse", user.id, file);
      setNurse((prev) => (prev ? { ...prev, photo_url: url } : prev));
      queryClient.invalidateQueries({ queryKey: ['nurse-self'] });
      toast.success("Photo updated successfully");
    } catch (error: any) {
      toast.error(error.message || "Failed to upload photo");
    } finally {
      setUploadingPhoto(false);
    }
  };

  // Opens the prescription the patient attached to a visit.
  const openPrescription = async (booking: Booking) => {
    if (!booking.prescription_path) return;
    try {
      window.open(await fileUrl(booking.prescription_path), "_blank", "noopener,noreferrer");
    } catch (error) {
      console.error("Opening the prescription failed:", error);
      toast.error("The prescription could not be opened");
    }
  };

  // Emergency jobs the patient gave to this nurse, kept up to date live.
  useEffect(() => {
    if (!nurse || !user) return;
    let latest = 0;
    const stop = watchNurseJobs(user.id, async (rows) => {
      const turn = ++latest;
      const open = rows.filter((row) => ["accepted", "in_progress"].includes(row.status));
      const jobs = await Promise.all(open.map(async (request) => {
        const offer = request.accepted_offer_id ? await readOffer(request.accepted_offer_id) : null;
        return { ...request, offer: offer ? { offered_price: offer.offered_price, eta_minutes: offer.eta_minutes } : null };
      }));
      if (turn === latest) setActiveJobs(jobs as ActiveEmergencyJob[]);
    });
    return stop;
  }, [nurse, user]);

  const fetchNurseProfile = async () => {
    if (!user) return;
    
    try {
      const { data: own, error } = await nurseSelf({ action: "get" });
      if (error) throw error;
      const data = own?.nurse;

      if (!data) {
        // No nurse profile found for this Google account
        toast.error("You don't have a nurse profile. Please register first.");
        navigate("/nurse-register");
        return;
      }

      if (data.status !== "approved") {
        toast.info("Your profile is pending approval. You'll get access once approved.");
      }

      setNurse(data);
      setFormData({
        phone: data.phone || "",
        area_of_service: data.area_of_service || "",
        home_visit_radius: data.home_visit_radius?.toString() || "",
        services_offered: data.services_offered || [],
        available_days: data.available_days || [],
        // Older shift names (Morning, Evening, Night) become the matching start times.
        available_shifts: availableVisitTimes({ available_shifts: data.available_shifts || [], slot_minutes: data.slot_minutes }, pakistanToday()),
        slot_minutes: slotLength(data.slot_minutes),
        leave_days: leaveList(data.leave_days),
        emergency_available: data.emergency_available || false,
        per_visit_fee: data.per_visit_fee?.toString() || "",
        per_hour_fee: data.per_hour_fee?.toString() || "",
        monthly_package_fee: data.monthly_package_fee?.toString() || "",
        fee_negotiable: data.fee_negotiable ?? true,
      });
    } catch (error) {
      console.error("Error fetching nurse profile:", error);
      toast.error("Failed to load profile");
    } finally {
      setLoading(false);
    }
  };

  const fetchBookings = async () => {
    if (!user) return;

    try {
      // Visits saved with this nurse's account, plus older ones linked by the signed nurse role.
      const [mine, older] = await Promise.all([
        fdb.from("nurse_bookings").select("*").eq("nurse_user_id", user.id),
        nurse ? fdb.from("nurse_bookings").select("*").eq("nurse_id", nurse.id) : Promise.resolve({ data: [], error: null }),
      ]);
      if (mine.error && older.error) throw mine.error;
      const byId = new Map<string, Booking>();
      for (const row of [...(older.data || []), ...(mine.data || [])]) byId.set(row.id, row);
      const rows = [...byId.values()].sort((a, b) =>
        (visitStart(a.preferred_date, a.preferred_time)?.getTime() ?? 0) -
        (visitStart(b.preferred_date, b.preferred_time)?.getTime() ?? 0));
      setBookings(rows);

      // A request that was not there before is announced once.
      const pendingIds = rows.filter((row) => row.status === "pending").map((row) => row.id);
      if (knownRequests.current && pendingIds.some((id) => !knownRequests.current!.has(id))) {
        playNotificationSound();
        toast.info("New visit request", {
          description: "A patient sent you an offer. Open Bookings to accept or decline.",
          action: { label: "View", onClick: () => setActiveTab("bookings") },
          duration: 15000,
        });
      }
      knownRequests.current = new Set([...(knownRequests.current || []), ...rows.map((row) => row.id)]);
    } catch (error) {
      console.error("Error fetching bookings:", error);
    }
  };

  // Live updates: a new request or a change by the patient shows up straight away.
  useEffect(() => {
    if (!user || !nurse) return;
    fetchBookings();
    return watchRows("nurse_bookings", "nurse_user_id", user.id, fetchBookings);
  }, [user, nurse?.id]);

  // Reminders 30 minutes before and at the time of every accepted visit, while this page is open.
  useEffect(() => {
    const fired = new Set<string>();
    const check = () => {
      for (const reminder of dueReminders(bookings, new Date(), fired)) {
        fired.add(reminder.key);
        const visit = bookings.find((b) => b.id === reminder.id);
        if (!visit) continue;
        playNotificationSound();
        toast.warning(reminder.kind === "now" ? "Visit time has arrived" : `Visit in ${reminder.minutes} minutes`, {
          description: `${visit.patient_name} — ${visit.service_needed}, ${visit.preferred_time}${visit.patient_address ? `, ${visit.patient_address}` : ""}`,
          duration: 30000,
        });
      }
    };
    check();
    const timer = setInterval(check, 30000);
    return () => clearInterval(timer);
  }, [bookings]);

  const handleArrayToggle = (field: string, value: string) => {
    setFormData(prev => {
      const arr = prev[field as keyof typeof prev] as string[];
      return {
        ...prev,
        [field]: arr.includes(value)
          ? arr.filter(v => v !== value)
          : [...arr, value]
      };
    });
  };

  const handleSaveProfile = async () => {
    if (!nurse) return;

    setSaving(true);
    try {
      const { error } = await nurseSelf({ action: "update", patch: {
          phone: formData.phone,
          area_of_service: formData.area_of_service || null,
          home_visit_radius: formData.home_visit_radius ? parseInt(formData.home_visit_radius) : null,
          services_offered: formData.services_offered,
          available_days: formData.available_days,
          available_shifts: formData.available_shifts,
          slot_minutes: formData.slot_minutes,
          leave_days: formData.leave_days,
          emergency_available: formData.emergency_available,
          per_visit_fee: parseInt(formData.per_visit_fee) || null,
          per_hour_fee: formData.per_hour_fee ? parseInt(formData.per_hour_fee) : null,
          monthly_package_fee: formData.monthly_package_fee ? parseInt(formData.monthly_package_fee) : null,
          fee_negotiable: formData.fee_negotiable,
        } });

      if (error) throw error;

      toast.success("Profile updated successfully");
      fetchNurseProfile();
      // Emergency pop-ups follow the saved "available for emergency" choice straight away.
      queryClient.invalidateQueries({ queryKey: ['nurse-menu-profile'] });
    } catch (error: any) {
      toast.error(error.message || "Failed to update profile");
    } finally {
      setSaving(false);
    }
  };

  // Saves one visit's new status. Accepting a visit adds its offered amount to the wallet (once).
  const setVisitStatus = async (bookingId: string, status: string, notes?: string) => {
    const updateData: any = { status };
    if (notes !== undefined) updateData.nurse_notes = notes;
    if (status === "confirmed") updateData.confirmed_at = new Date().toISOString();
    if (status === "completed") updateData.completed_at = new Date().toISOString();
    if (status === "cancelled") updateData.cancelled_at = new Date().toISOString();

    const { error } = await fdb.from("nurse_bookings").update(updateData).eq("id", bookingId);
    if (error) throw error;

    if (status === "confirmed" || status === "completed") {
      const { error: earningsError } = await nurseSelf({ action: "earn", bookingId });
      if (earningsError) {
        console.error('Error adding earnings:', earningsError);
        toast.error('Booking updated but failed to add the amount to your wallet');
      }
      queryClient.invalidateQueries({ queryKey: ['nurse-self'] });
    }
  };

  // Accepts or declines every pending visit of one request (the patient's offer covers all of them).
  const answerOffer = async (group: Booking[], status: "confirmed" | "cancelled") => {
    const pending = group.filter((visit) => visit.status === "pending");
    if (pending.length === 0) return;
    setBusyGroup(groupKey(group[0]));
    try {
      for (const visit of pending) await setVisitStatus(visit.id, status);
      const total = pending.reduce((sum, visit) => sum + (visit.offered_price || nurse?.per_visit_fee || 0), 0);
      toast.success(status === "confirmed"
        ? `Offer accepted: ${pending.length} ${pending.length === 1 ? "visit" : "visits"}, PKR ${total.toLocaleString()} added to your wallet`
        : "Offer declined. The times are free again.");
      fetchBookings();
    } catch (error: any) {
      toast.error(error.message || "Failed to update booking");
      fetchBookings();
    } finally {
      setBusyGroup(null);
    }
  };

  const handleUpdateBookingStatus = async (bookingId: string, status: string) => {
    try {
      await setVisitStatus(bookingId, status, bookingNotes);

      // Send confirmation emails (nurse-confirm flow)
      if (status === "confirmed") {
        const booking = bookings.find((b) => b.id === bookingId);
        if (booking) {
          try {
            let patientEmail: string | undefined;
            if (booking.patient_id) {
              const { data: emailData, error: emailErr } = await invokeFunction("send-admin-notification",
                { body: { action: "get_user_email", userId: booking.patient_id } }
              );
              if (emailErr) throw emailErr;
              patientEmail = emailData?.email || undefined;
            }

            await sendAdminEmailNotification({
              type: "nurse_booking",
              status: "confirmed",
              bookingId: booking.id.slice(0, 8).toUpperCase(),
              patientName: booking.patient_name,
              patientPhone: booking.patient_phone || undefined,
              patientEmail,
              patientUserId: booking.patient_id || undefined,
              patientAddress: booking.patient_address || undefined,
              nurseName: nurse?.full_name || "Nurse",
              nurseQualification: nurse?.qualification || undefined,
              nursePhone: nurse?.phone || undefined,
              serviceNeeded: booking.service_needed,
              preferredDate: format(new Date(booking.preferred_date), "d MMM yyyy"),
              preferredTime: booking.preferred_time || undefined,
              nurseNotes: bookingNotes || undefined,
              serviceFee: booking.offered_price || nurse?.per_visit_fee || undefined,
            });
          } catch (notifyErr: any) {
            console.error("Nurse confirmation email failed:", notifyErr);
            toast.error("Booking confirmed, but email could not be sent.");
          }
        }
      }

      toast.success(`Booking ${status}`);
      setSelectedBooking(null);
      setBookingNotes("");
      fetchBookings();
    } catch (error: any) {
      toast.error(error.message || "Failed to update booking");
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "confirmed":
        return <Badge className="bg-green-100 text-green-700">Confirmed</Badge>;
      case "completed":
        return <Badge className="bg-blue-100 text-blue-700">Completed</Badge>;
      case "cancelled":
        return <Badge variant="destructive">Cancelled</Badge>;
      default:
        return <Badge variant="secondary">Pending</Badge>;
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <main className="pt-16 pb-8">
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-rose-600" />
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (!nurse) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <main className="pt-16 pb-8">
          <div className="container mx-auto px-4 py-12 text-center">
            <Heart className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <h2 className="text-lg font-semibold mb-2">No Nurse Profile Found</h2>
            <p className="text-sm text-muted-foreground mb-4">
              Please register as a nurse to access this dashboard.
            </p>
            <Button onClick={() => navigate("/nurse-register")} className="bg-rose-600 hover:bg-rose-700">
              Register as Nurse
            </Button>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const pendingBookings = bookings.filter(b => b.status === "pending").length;

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-16 pb-8">
        <div className="container mx-auto px-4 py-6">
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-4">
              <div className="relative">
                <div className="w-16 h-16 rounded-full bg-rose-100 flex items-center justify-center overflow-hidden">
                  {nurse.photo_url ? (
                    <img src={nurse.photo_url} alt={nurse.full_name} className="w-full h-full object-cover" />
                  ) : (
                    <Heart className="w-8 h-8 text-rose-600" />
                  )}
                </div>
                <label
                  className="absolute -bottom-1 -right-1 w-7 h-7 bg-rose-600 rounded-full flex items-center justify-center cursor-pointer hover:bg-rose-700"
                  title="Change profile picture"
                >
                  {uploadingPhoto ? (
                    <Loader2 className="w-3 h-3 text-white animate-spin" />
                  ) : (
                    <Camera className="w-3 h-3 text-white" />
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    aria-label="Change profile picture"
                    disabled={uploadingPhoto}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file) handlePhotoUpload(file);
                    }}
                  />
                </label>
              </div>
              <div>
                <h1 className="text-lg font-bold">{nurse.full_name}</h1>
                <p className="text-sm text-muted-foreground">{nurse.qualification}</p>
                <div className="flex items-center gap-2 mt-1">
                  {nurse.status === "approved" ? (
                    <Badge className="bg-green-100 text-green-700">
                      <CheckCircle className="w-3 h-3 mr-1" />
                      Verified
                    </Badge>
                  ) : (
                    <Badge variant="secondary">
                      <Clock className="w-3 h-3 mr-1" />
                      Pending Approval
                    </Badge>
                  )}
                  {pendingBookings > 0 && (
                    <Badge variant="destructive">
                      {pendingBookings} New Booking{pendingBookings > 1 ? "s" : ""}
                    </Badge>
                  )}
                </div>
              </div>
            </div>
            <div className="flex gap-2 flex-wrap">
              {nurse.status === "approved" && (
                <>
                  <NotificationToggleButton />
                  <Link to="/nurse-emergency-feed">
                    <Button size="sm" className="gap-2 bg-red-600 hover:bg-red-700">
                      <AlertTriangle className="w-4 h-4" />
                      Emergency Requests
                    </Button>
                  </Link>
                </>
              )}
              <Link to={`/nurse/${nurse.id}`} target="_blank">
                <Button variant="outline" size="sm" className="gap-2">
                  <ExternalLink className="w-4 h-4" />
                  View Public Profile
                </Button>
              </Link>
            </div>
          </div>

          {/* Active Emergency Jobs Banner */}
          {activeJobs.length > 0 && (
            <div className="mb-6 space-y-3">
              {activeJobs.map((job) => (
                <Card key={job.id} className="border-2 border-green-500 bg-gradient-to-r from-green-50 to-emerald-50 overflow-hidden">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="relative">
                          <div className="w-12 h-12 rounded-full bg-green-500 flex items-center justify-center">
                            <AlertTriangle className="w-6 h-6 text-white" />
                          </div>
                          <span className="absolute -top-1 -right-1 flex h-4 w-4">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-4 w-4 bg-green-500"></span>
                          </span>
                        </div>
                        <div>
                          <p className="font-bold text-green-800 text-sm">🎉 ACTIVE JOB - PATIENT WAITING</p>
                          <p className="text-sm text-green-700">{job.patient_name} • {job.city || 'Location shared'}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <Badge className="bg-green-600 text-white text-xs">
                              PKR {job.offer?.offered_price?.toLocaleString() || 'N/A'}
                            </Badge>
                            <Badge variant="outline" className="text-xs border-green-500 text-green-700">
                              {job.status === "in_progress" ? "In Progress" : "Accepted"}
                            </Badge>
                          </div>
                        </div>
                      </div>
                      <Button 
                        className="bg-green-600 hover:bg-green-700 shrink-0"
                        onClick={() => navigate(`/nurse-active-job/${job.id}`)}
                      >
                        Start Service →
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* Stats Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
            <Card>
              <CardContent className="p-4 text-center">
                <Star className="w-5 h-5 text-yellow-500 mx-auto mb-1" />
                <p className="text-lg font-bold">{nurse.rating || "New"}</p>
                <p className="text-xs text-muted-foreground">Rating</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4 text-center">
                <MessageSquare className="w-5 h-5 text-rose-600 mx-auto mb-1" />
                <p className="text-lg font-bold">{bookings.length}</p>
                <p className="text-xs text-muted-foreground">Total Bookings</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4 text-center">
                <CheckCircle className="w-5 h-5 text-green-600 mx-auto mb-1" />
                <p className="text-lg font-bold">{bookings.filter(b => b.status === "completed").length}</p>
                <p className="text-xs text-muted-foreground">Completed</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4 text-center">
                <Clock className="w-5 h-5 text-orange-600 mx-auto mb-1" />
                <p className="text-lg font-bold">{pendingBookings}</p>
                <p className="text-xs text-muted-foreground">Pending</p>
              </CardContent>
            </Card>
          </div>

          {/* Tabs */}
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="mb-4 flex-wrap h-auto gap-1">
              <TabsTrigger value="profile" className="text-xs">Profile</TabsTrigger>
              <TabsTrigger value="services" className="text-xs">Services</TabsTrigger>
              <TabsTrigger value="availability" className="text-xs">Availability</TabsTrigger>
              <TabsTrigger value="bookings" className="text-xs">
                Bookings
                {pendingBookings > 0 && (
                  <Badge variant="destructive" className="ml-1 h-4 w-4 p-0 text-[10px]">
                    {pendingBookings}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="wallet" className="text-xs">
                <Wallet className="w-3 h-3 mr-1" />
                Wallet
              </TabsTrigger>
            </TabsList>

            {/* Profile Tab */}
            <TabsContent value="profile">
              <Card>
                <CardHeader className="py-3">
                  <CardTitle className="text-sm">Contact Information</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div>
                    <Label className="text-xs">Phone Number</Label>
                    <Input
                      value={formData.phone}
                      onChange={(e) => setFormData(prev => ({ ...prev, phone: e.target.value }))}
                      className="text-xs h-8"
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Area of Service</Label>
                    <Input
                      value={formData.area_of_service}
                      onChange={(e) => setFormData(prev => ({ ...prev, area_of_service: e.target.value }))}
                      placeholder="e.g., DHA, Gulberg, Model Town"
                      className="text-xs h-8"
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Home Visit Radius (km)</Label>
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        min="1"
                        max="100"
                        value={formData.home_visit_radius}
                        onChange={(e) => setFormData(prev => ({ ...prev, home_visit_radius: e.target.value }))}
                        placeholder="e.g., 10"
                        className="text-xs h-8 flex-1"
                      />
                      <span className="text-xs text-muted-foreground">km</span>
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-1">
                      Maximum distance you're willing to travel for home visits
                    </p>
                  </div>
                  <div className="flex items-center gap-2 p-3 bg-orange-50 rounded-lg">
                    <Checkbox
                      checked={formData.emergency_available}
                      onCheckedChange={(checked) => setFormData(prev => ({ ...prev, emergency_available: !!checked }))}
                    />
                    <Label className="text-xs">Available for Emergency Calls</Label>
                  </div>
                  <Button 
                    onClick={handleSaveProfile} 
                    disabled={saving}
                    className="w-full bg-rose-600 hover:bg-rose-700"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                    Save Changes
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Services Tab */}
            <TabsContent value="services">
              <Card>
                <CardHeader className="py-3">
                  <CardTitle className="text-sm">Services You Offer</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {SERVICES.map((service) => (
                      <div
                        key={service}
                        onClick={() => handleArrayToggle("services_offered", service)}
                        className={`p-2 border rounded-lg cursor-pointer text-xs transition-colors ${
                          formData.services_offered.includes(service)
                            ? "bg-rose-100 border-rose-400 text-rose-700"
                            : "hover:border-rose-300"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Checkbox checked={formData.services_offered.includes(service)} />
                          <span>{service}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <Button 
                    onClick={handleSaveProfile} 
                    disabled={saving}
                    className="w-full bg-rose-600 hover:bg-rose-700"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                    Save Services
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Availability Tab */}
            <TabsContent value="availability">
              <Card>
                <CardHeader className="py-3">
                  <CardTitle className="text-sm">Dates, Available Times & Pricing</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <p className="text-sm text-muted-foreground mb-3">Choose how long one visit takes, your weekly days and your start times, then save. Check any date below to see your available and booked times in Pakistan time.</p>
                    <Label className="text-xs mb-2 block">Available Days</Label>
                    <div className="flex flex-wrap gap-2">
                      {DAYS_OF_WEEK.map((day) => (
                        <button
                          key={day}
                          type="button"
                          aria-label={day}
                          aria-pressed={formData.available_days.includes(day)}
                          onClick={() => handleArrayToggle("available_days", day)}
                          className={`px-3 py-1.5 rounded-full text-xs transition-colors ${
                            formData.available_days.includes(day)
                              ? "bg-rose-600 text-white"
                              : "bg-muted hover:bg-rose-100"
                          }`}
                        >
                          {day.slice(0, 3)}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs mb-2 block">Length of One Visit</Label>
                    <div className="flex flex-wrap gap-2" role="group" aria-label="Length of one visit">
                      {SLOT_LENGTHS.map((minutes) => (
                        <Button key={minutes} type="button" size="sm"
                          variant={formData.slot_minutes === minutes ? "default" : "outline"}
                          aria-pressed={formData.slot_minutes === minutes}
                          onClick={() => setFormData(prev => ({
                            ...prev,
                            slot_minutes: minutes,
                            // Times that do not exist for the new length are dropped.
                            available_shifts: prev.available_shifts.filter(time => slotTimes(minutes).includes(time)),
                          }))}>
                          {minutes} minutes
                        </Button>
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">
                      {formData.slot_minutes} minutes gives {slotTimes(formData.slot_minutes).length} times over 24 hours. Changing the length keeps only the times that still fit, so check your times below.
                    </p>
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <Label className="text-xs">
                        Available Visit Times (PKT) · {formData.available_shifts.length} of {slotTimes(formData.slot_minutes).length} selected
                      </Label>
                      <div className="flex gap-2">
                        <Button type="button" size="sm" variant="ghost" className="h-7 text-xs"
                          onClick={() => setFormData(prev => ({ ...prev, available_shifts: slotTimes(prev.slot_minutes) }))}>
                          Select all
                        </Button>
                        <Button type="button" size="sm" variant="ghost" className="h-7 text-xs"
                          onClick={() => setFormData(prev => ({ ...prev, available_shifts: [] }))}>
                          Clear
                        </Button>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2" data-testid="visit-times">
                      {slotTimes(formData.slot_minutes).map((time) => {
                        const selected = formData.available_shifts.includes(time);
                        return (
                          <Button key={time} type="button" size="sm" className="text-xs px-1"
                            variant={selected ? "default" : "outline"}
                            aria-label={`Available at ${time}`}
                            aria-pressed={selected}
                            onClick={() => setFormData(prev => ({
                              ...prev,
                              available_shifts: slotTimes(prev.slot_minutes).filter(t => (t === time ? !selected : prev.available_shifts.includes(t))),
                            }))}>
                            {time}
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="rounded-lg border p-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <CalendarOff className="w-4 h-4 text-rose-600" />
                      <Label>Leave / Off Days</Label>
                    </div>
                    <p className="text-xs text-muted-foreground">Mark the dates you are off, with a reason such as Eid or a wedding. Patients see this on your profile and cannot book those dates.</p>
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_1.5fr_auto] gap-2 items-end">
                      <div>
                        <Label htmlFor="leave-from" className="text-xs">From</Label>
                        <Input id="leave-from" type="date" min={pakistanToday()} value={leaveDraft.from} className="text-xs h-8"
                          onChange={e => setLeaveDraft(prev => ({ ...prev, from: e.target.value, to: prev.to && prev.to >= e.target.value ? prev.to : e.target.value }))} />
                      </div>
                      <div>
                        <Label htmlFor="leave-to" className="text-xs">To</Label>
                        <Input id="leave-to" type="date" min={leaveDraft.from || pakistanToday()} value={leaveDraft.to} className="text-xs h-8"
                          onChange={e => setLeaveDraft(prev => ({ ...prev, to: e.target.value }))} />
                      </div>
                      <div>
                        <Label htmlFor="leave-reason" className="text-xs">Reason</Label>
                        <Input id="leave-reason" maxLength={80} placeholder="Eid, wedding, travel…" value={leaveDraft.reason} className="text-xs h-8"
                          onChange={e => setLeaveDraft(prev => ({ ...prev, reason: e.target.value }))} />
                      </div>
                      <Button type="button" size="sm" variant="outline"
                        onClick={() => {
                          const to = leaveDraft.to || leaveDraft.from;
                          if (!leaveDraft.from || to < leaveDraft.from) { toast.error("Choose the leave dates."); return; }
                          if (!leaveDraft.reason.trim()) { toast.error("Add a reason for the leave."); return; }
                          if (formData.leave_days.length >= 60) { toast.error("Remove an older leave first."); return; }
                          setFormData(prev => ({ ...prev, leave_days: leaveList([...prev.leave_days, { from: leaveDraft.from, to, reason: leaveDraft.reason.trim() }]) }));
                          setLeaveDraft({ from: "", to: "", reason: "" });
                        }}>
                        Add leave
                      </Button>
                    </div>
                    {formData.leave_days.length === 0 ? (
                      <p className="text-xs text-muted-foreground">No leave marked.</p>
                    ) : (
                      <ul className="space-y-2" data-testid="leave-list">
                        {formData.leave_days.map((item, index) => (
                          <li key={`${item.from}-${item.to}-${index}`} className="flex items-center justify-between gap-2 rounded-md bg-muted px-3 py-2 text-sm">
                            <span><span className="font-medium">{leaveLabel(item)}</span> — {item.reason}</span>
                            <Button type="button" size="icon" variant="ghost" className="h-7 w-7" aria-label={`Remove leave ${leaveLabel(item)}`}
                              onClick={() => setFormData(prev => ({ ...prev, leave_days: prev.leave_days.filter((_, i) => i !== index) }))}>
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </li>
                        ))}
                      </ul>
                    )}
                    <p className="text-xs text-muted-foreground">Press “Save Availability” to publish your times and leave.</p>
                  </div>
                  <div className="rounded-lg border p-4 space-y-3">
                    <Label htmlFor="nurse-schedule-date">Check a Date</Label>
                    <Input id="nurse-schedule-date" type="date" value={scheduleDate} min={pakistanToday()}
                      onChange={e => setScheduleDate(e.target.value)} />
                    <p className="text-sm font-medium">{visitDay(scheduleDate)} · PKT</p>
                    {leaveOn(formData.leave_days, scheduleDate) && (
                      <Badge variant="destructive">On leave — {leaveOn(formData.leave_days, scheduleDate)!.reason}</Badge>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {slotTimes(formData.slot_minutes).map(time => {
                        const booked = overlapsBooked(time, formData.slot_minutes, bookings
                          .filter(b => b.preferred_date === scheduleDate && b.status !== "cancelled")
                          .map(b => ({ time: b.preferred_time, minutes: (b as any).duration_minutes })));
                        const available = availableVisitTimes(formData, scheduleDate).includes(time);
                        if (!booked && !available) return null;
                        return <Badge key={time} variant={booked ? "destructive" : "secondary"}>
                          {time} — {booked ? "Booked" : "Available"}
                        </Badge>;
                      })}
                    </div>
                    {availableVisitTimes(formData, scheduleDate).length === 0 && (
                      <p className="text-xs text-muted-foreground">No times open for patients on this date.</p>
                    )}
                    <p className="text-xs text-muted-foreground">Existing bookings stay reserved when you change availability.</p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="text-xs">Per Visit Fee (PKR)</Label>
                      <Input
                        type="number"
                        value={formData.per_visit_fee}
                        onChange={(e) => setFormData(prev => ({ ...prev, per_visit_fee: e.target.value }))}
                        className="text-xs h-8"
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Per Hour Fee (PKR)</Label>
                      <Input
                        type="number"
                        value={formData.per_hour_fee}
                        onChange={(e) => setFormData(prev => ({ ...prev, per_hour_fee: e.target.value }))}
                        className="text-xs h-8"
                      />
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs">Monthly Package (PKR)</Label>
                    <Input
                      type="number"
                      value={formData.monthly_package_fee}
                      onChange={(e) => setFormData(prev => ({ ...prev, monthly_package_fee: e.target.value }))}
                      className="text-xs h-8"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox
                      checked={formData.fee_negotiable}
                      onCheckedChange={(checked) => setFormData(prev => ({ ...prev, fee_negotiable: !!checked }))}
                    />
                    <Label className="text-xs">Fee is Negotiable</Label>
                  </div>
                  <Button 
                    onClick={handleSaveProfile} 
                    disabled={saving}
                    className="w-full bg-rose-600 hover:bg-rose-700"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                    Save Availability
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Bookings Tab */}
            <TabsContent value="bookings">
              <Card>
                <CardHeader className="py-3">
                  <CardTitle className="text-sm">Booking Requests</CardTitle>
                </CardHeader>
                <CardContent>
                  {bookings.length === 0 ? (
                    <div className="text-center py-8">
                      <MessageSquare className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
                      <p className="text-sm text-muted-foreground">No booking requests yet</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {Object.values(
                        bookings.reduce<Record<string, Booking[]>>((groups, booking) => {
                          (groups[groupKey(booking)] ||= []).push(booking);
                          return groups;
                        }, {}),
                      )
                        .sort((a, b) => (b[0].created_at || "").localeCompare(a[0].created_at || ""))
                        .map((group) => {
                          const first = group[0];
                          const key = groupKey(first);
                          const price = (visit: Booking) => visit.offered_price || nurse?.per_visit_fee || 0;
                          const total = group.reduce((sum, visit) => sum + price(visit), 0);
                          const pending = group.filter((visit) => visit.status === "pending");
                          return (
                            <div key={key} className="p-3 border rounded-lg" data-testid="visit-request">
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <p className="text-sm font-medium">{first.patient_name}</p>
                                  <p className="text-xs text-muted-foreground">{first.service_needed}</p>
                                  <a href={`tel:${first.patient_phone}`} className="text-xs text-rose-600">{first.patient_phone}</a>
                                  {first.patient_address && (
                                    <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                                      <MapPin className="w-3 h-3" /> {first.patient_address}
                                    </p>
                                  )}
                                  <div className="flex flex-wrap gap-3 mt-1">
                                    {mapsLink(first) && (
                                      <a href={mapsLink(first)!} target="_blank" rel="noopener noreferrer" className="text-xs text-primary flex items-center gap-1 hover:underline">
                                        <Navigation className="w-3 h-3" /> Open in Google Maps
                                      </a>
                                    )}
                                    {first.prescription_path && (
                                      <button type="button" onClick={() => openPrescription(first)} className="text-xs text-primary flex items-center gap-1 hover:underline">
                                        <FileText className="w-3 h-3" /> Open prescription
                                      </button>
                                    )}
                                  </div>
                                </div>
                                <div className="text-right">
                                  <p className="text-xs text-muted-foreground">
                                    {group.length} {group.length === 1 ? "visit" : "visits"} × PKR {price(first).toLocaleString()}
                                  </p>
                                  <p className="text-sm font-semibold" data-testid="request-total">Total PKR {total.toLocaleString()}</p>
                                </div>
                              </div>

                              <div className="mt-2 space-y-1">
                                {group.map((booking) => {
                                  const link = calendarLink(booking);
                                  return (
                                    <div key={booking.id} className="flex items-center justify-between gap-2 rounded-md bg-muted/50 px-2 py-1.5">
                                      <button
                                        type="button"
                                        className="flex items-center gap-2 text-xs text-left hover:underline"
                                        onClick={() => {
                                          setSelectedBooking(booking);
                                          setBookingNotes(booking.nurse_notes || "");
                                        }}
                                      >
                                        <Calendar className="w-3 h-3" />
                                        {visitDay(booking.preferred_date)}
                                        <Clock className="w-3 h-3 ml-1" />
                                        {booking.preferred_time}
                                      </button>
                                      <div className="flex items-center gap-2">
                                        {link && booking.status !== "cancelled" && (
                                          <a
                                            href={link}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="text-xs text-primary flex items-center gap-1 hover:underline"
                                            aria-label={`Add visit on ${visitDay(booking.preferred_date)} to Google Calendar`}
                                          >
                                            <CalendarPlus className="w-3 h-3" /> Calendar
                                          </a>
                                        )}
                                        {getStatusBadge(booking.status)}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>

                              {pending.length > 0 && (
                                <div className="flex gap-2 mt-3">
                                  <Button
                                    size="sm"
                                    className="flex-1 bg-green-600 hover:bg-green-700"
                                    disabled={busyGroup === key}
                                    onClick={() => answerOffer(group, "confirmed")}
                                  >
                                    {busyGroup === key ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <CheckCircle className="w-4 h-4 mr-1" />}
                                    Accept offer
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="destructive"
                                    className="flex-1"
                                    disabled={busyGroup === key}
                                    onClick={() => answerOffer(group, "cancelled")}
                                  >
                                    <XCircle className="w-4 h-4 mr-1" />
                                    Decline
                                  </Button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* Wallet Tab - Using a wrapper component */}
            <TabsContent value="wallet">
              <NurseWalletSection />
            </TabsContent>
          </Tabs>
        </div>

        {/* Booking Detail Dialog */}
        <Dialog open={!!selectedBooking} onOpenChange={() => setSelectedBooking(null)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="text-sm">Booking Details</DialogTitle>
            </DialogHeader>
            {selectedBooking && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">Patient</span>
                    <span className="text-sm font-medium">{selectedBooking.patient_name}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">Phone</span>
                    <a href={`tel:${selectedBooking.patient_phone}`} className="text-sm text-rose-600">
                      {selectedBooking.patient_phone}
                    </a>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-xs text-muted-foreground">{bookedServices(selectedBooking).length > 1 ? "Services" : "Service"}</span>
                    <div className="flex flex-wrap justify-end gap-1 max-w-[220px]">
                      {bookedServices(selectedBooking).map((service) => (
                        <Badge key={service} variant="secondary" className="text-xs">{service}</Badge>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">Date</span>
                    <span className="text-sm">{visitDay(selectedBooking.preferred_date)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">Time</span>
                    <span className="text-sm">{selectedBooking.preferred_time}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">Offer for this visit</span>
                    <span className="text-sm font-medium">
                      PKR {(selectedBooking.offered_price || nurse?.per_visit_fee || 0).toLocaleString()}
                      {selectedBooking.total_visits > 1 ? ` (visit ${selectedBooking.visit_number} of ${selectedBooking.total_visits})` : ""}
                    </span>
                  </div>
                  {calendarLink(selectedBooking) && (
                    <a
                      href={calendarLink(selectedBooking)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-primary flex items-center gap-1 hover:underline"
                    >
                      <CalendarPlus className="w-3 h-3" /> Add to Google Calendar
                    </a>
                  )}
                  {selectedBooking.patient_address && (
                    <div className="flex items-start justify-between">
                      <span className="text-xs text-muted-foreground">Address</span>
                      <span className="text-sm text-right max-w-[200px]">{selectedBooking.patient_address}</span>
                    </div>
                  )}
                  {mapsLink(selectedBooking) && (
                    <Button asChild variant="outline" size="sm" className="w-full">
                      <a href={mapsLink(selectedBooking)!} target="_blank" rel="noopener noreferrer">
                        <Navigation className="w-4 h-4 mr-2" />
                        {typeof selectedBooking.patient_lat === "number" ? "Open GPS location in Google Maps" : "Open address in Google Maps"}
                      </a>
                    </Button>
                  )}
                  {selectedBooking.prescription_path && (
                    <Button variant="outline" size="sm" className="w-full" onClick={() => openPrescription(selectedBooking)}>
                      <FileText className="w-4 h-4 mr-2" />
                      Open prescription{selectedBooking.prescription_name ? ` (${selectedBooking.prescription_name})` : ""}
                    </Button>
                  )}
                  {selectedBooking.notes && (
                    <div>
                      <span className="text-xs text-muted-foreground">Patient Notes</span>
                      <p className="text-sm mt-1 p-2 bg-muted rounded">{selectedBooking.notes}</p>
                    </div>
                  )}
                </div>

                <div>
                  <Label className="text-xs">Your Notes</Label>
                  <Textarea
                    value={bookingNotes}
                    onChange={(e) => setBookingNotes(e.target.value)}
                    placeholder="Add notes about this booking..."
                    className="text-xs mt-1"
                    rows={2}
                  />
                </div>

                {selectedBooking.status === "pending" && (
                  <div className="flex gap-2">
                    <Button
                      className="flex-1 bg-green-600 hover:bg-green-700"
                      onClick={() => handleUpdateBookingStatus(selectedBooking.id, "confirmed")}
                    >
                      <CheckCircle className="w-4 h-4 mr-1" />
                      Confirm
                    </Button>
                    <Button
                      variant="destructive"
                      className="flex-1"
                      onClick={() => handleUpdateBookingStatus(selectedBooking.id, "cancelled")}
                    >
                      <XCircle className="w-4 h-4 mr-1" />
                      Decline
                    </Button>
                  </div>
                )}
                {selectedBooking.status === "confirmed" && (
                  <Button
                    className="w-full bg-blue-600 hover:bg-blue-700"
                    onClick={() => handleUpdateBookingStatus(selectedBooking.id, "completed")}
                  >
                    <CheckCircle className="w-4 h-4 mr-1" />
                    Mark as Completed
                  </Button>
                )}
              </div>
            )}
          </DialogContent>
        </Dialog>
      </main>
      <Footer />
    </div>
  );
};

export default NurseDashboard;
