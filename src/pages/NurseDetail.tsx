import { useState, useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
  DialogTrigger,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { fdb } from "@/lib/firestoreDb";
import { createNurseVisits, takenNurseTimes } from "@/lib/bookingStore";
import { MAX_VISITS, pakistanToday, availableVisitTimes, offerTotal, visitDay, visitStart, visitsProblem, slotLength, slotTimes, overlapsBooked, leaveOn, upcomingLeave, leaveLabel, type Visit } from "@/lib/visits";
import { generateBookingUniqueId } from "@/utils/generateBookingId";
import { useAuth } from "@/contexts/AuthContext";
import { useWallet } from "@/hooks/useWallet";
import { toast } from "sonner";
import { sendAdminEmailNotification } from "@/utils/adminNotifications";
import { 
  Heart, 
  MapPin, 
  Star, 
  Clock, 
  Phone,
  Loader2,
  CheckCircle,
  ArrowLeft,
  Calendar,
  Award,
  Globe,
  AlertCircle,
  Syringe,
  MessageCircle,
  CalendarPlus,
  X,
  Building2
} from "lucide-react";
import HospitalBadges from "@/components/HospitalBadges";
import { Checkbox } from "@/components/ui/checkbox";
import { useGeolocation } from "@/hooks/useGeolocation";
import { addressFor } from "@/lib/currentAddress";
import { uploadFile } from "@/lib/firebaseFiles";
import { MAX_VISIT_SERVICES, mapsLink, prescriptionPath, prescriptionProblem, serviceLabel } from "@/lib/visitDetails";

interface Nurse {
  id: string;
  full_name: string;
  photo_url: string | null;
  qualification: string;
  experience_years: number;
  city: string;
  area_of_service: string | null;
  home_visit_radius: number;
  services_offered: string[];
  department_experience: string[];
  available_days: string[];
  available_shifts: string[];
  slot_minutes?: number | null;
  leave_days?: unknown;
  emergency_available: boolean;
  per_visit_fee: number;
  per_hour_fee: number | null;
  monthly_package_fee: number | null;
  fee_negotiable: boolean;
  certifications: string[];
  languages_spoken: string[];
  rating: number;
  review_count: number;
  gender: string;
  phone: string;
  whatsapp_number: string | null;
  status?: string;
}

interface HospitalAffiliation {
  hospital_id: string;
  hospital_name: string;
  hospital_slug: string;
  department: string | null;
  is_current: boolean;
}

const NurseDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addCredits, creditsPerBooking, isEnabled: walletEnabled } = useWallet();
  const [nurse, setNurse] = useState<Nurse | null>(null);
  const [hospitals, setHospitals] = useState<HospitalAffiliation[]>([]);
  const [loading, setLoading] = useState(true);
  const [showBookingDialog, setShowBookingDialog] = useState(false);
  const [submittingBooking, setSubmittingBooking] = useState(false);
  const [userProfile, setUserProfile] = useState<{
    full_name: string | null;
    phone: string | null;
    city: string | null;
    age: number | null;
    gender: string | null;
  } | null>(null);
  const [bookingForm, setBookingForm] = useState({
    patient_name: "",
    patient_phone: "",
    patient_address: "",
    services_needed: [] as string[],
    preferred_date: "",
    preferred_time: "",
    notes: "",
  });
  // The GPS position the patient fetched for the visit, and the prescription they attached.
  const [position, setPosition] = useState<{ lat: number; lng: number } | null>(null);
  const [prescription, setPrescription] = useState<File | null>(null);
  const [locating, setLocating] = useState(false);
  const { getCurrentPosition } = useGeolocation();

  const fetchLocation = async () => {
    setLocating(true);
    try {
      const found = await getCurrentPosition();
      if (!found) return;
      const lat = Number(found.latitude.toFixed(6));
      const lng = Number(found.longitude.toFixed(6));
      setPosition({ lat, lng });
      const address = await addressFor(lat, lng);
      setBookingForm(prev => ({
        ...prev,
        patient_address: address || prev.patient_address || `GPS location ${lat}, ${lng}`,
      }));
      toast.success(address ? "Your address was added from Google Maps" : "Your GPS location was added");
    } finally {
      setLocating(false);
    }
  };

  const toggleService = (service: string) =>
    setBookingForm(prev => ({
      ...prev,
      services_needed: prev.services_needed.includes(service)
        ? prev.services_needed.filter(item => item !== service)
        : [...prev.services_needed, service].slice(0, MAX_VISIT_SERVICES),
    }));

  const choosePrescription = (file: File | undefined) => {
    if (!file) return;
    const problem = prescriptionProblem(file);
    if (problem) {
      toast.error(problem);
      return;
    }
    setPrescription(file);
  };

  // Each visit has its own date and time; the offer is the price for one visit.
  const [visits, setVisits] = useState<Visit[]>([{ date: "", time: "" }]);
  const [offer, setOffer] = useState("");
  const [takenTimes, setTakenTimes] = useState<Record<string, Array<{ time: string; minutes: number | null }>>>({});
  const visitDates = visits.map((visit) => visit.date).filter(Boolean).join(",");

  useEffect(() => {
    if (nurse?.per_visit_fee) setOffer((current) => current || String(nurse.per_visit_fee));
  }, [nurse]);

  // Times this nurse already has booked on the chosen days are shown as taken.
  useEffect(() => {
    if (!nurse || !user || !showBookingDialog) return;
    for (const day of new Set(visitDates.split(",").filter(Boolean))) {
      // Visits booked under any visit length count, so a changed length never double-books.
      takenNurseTimes(nurse.id, day, [...new Set([30, 45, 60].flatMap(slotTimes))]).then((times) =>
        setTakenTimes((current) => ({ ...current, [day]: times })))
        .catch(() => toast.error("Booked times could not be checked. Availability will be checked again when you submit."));
    }
  }, [nurse, user, visitDates, showBookingDialog]);

  const setVisit = (index: number, patch: Partial<Visit>) =>
    setVisits((current) => current.map((visit, i) => (i === index ? { ...visit, ...patch } : visit)));
  const pricePerVisit = Math.round(Number(offer)) || 0;

  // Fetch user profile
  useEffect(() => {
    const fetchUserProfile = async () => {
      if (!user) {
        setUserProfile(null);
        return;
      }
      
      const { data, error } = await fdb
        .from("profiles")
        .select("full_name, phone, city, age, gender")
        .eq("user_id", user.id)
        .maybeSingle();
      
      if (!error && data) {
        setUserProfile(data);
      }
    };
    
    fetchUserProfile();
  }, [user]);

  // Pre-fill booking form when dialog opens
  useEffect(() => {
    if (showBookingDialog && userProfile) {
      setBookingForm(prev => ({
        ...prev,
        patient_name: prev.patient_name || userProfile.full_name || "",
        patient_phone: prev.patient_phone || userProfile.phone || "",
      }));
    }
  }, [showBookingDialog, userProfile]);

  useEffect(() => {
    fetchNurse();
    fetchHospitalAffiliations();
  }, [id]);

  const fetchNurse = async () => {
    if (!id) return;
    
    try {
      const { data, error } = await supabase
        .from("public_nurses" as any)
        .select("*")
        .eq("id", id)
        .single();

      if (error) throw error;
      // A nurse the admin switched offline has no public profile.
      setNurse((data as any)?.is_active === false ? null : (data as unknown as Nurse));
    } catch (error) {
      console.error("Error fetching nurse:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchHospitalAffiliations = async () => {
    if (!id) return;
    try {
      const { data } = await supabase
        .from("nurse_hospitals")
        .select(`
          hospital_id,
          department,
          is_current,
          hospital:hospitals(name, slug)
        `)
        .eq("nurse_id", id);

      if (data) {
        const affiliations = data.map((item: any) => ({
          hospital_id: item.hospital_id,
          hospital_name: item.hospital?.name || "Unknown Hospital",
          hospital_slug: item.hospital?.slug || "",
          department: item.department,
          is_current: item.is_current ?? true,
        }));
        setHospitals(affiliations);
      }
    } catch (error) {
      console.error("Error fetching hospital affiliations:", error);
    }
  };

  const handleCall = () => {
    if (nurse?.phone) {
      window.location.href = `tel:${nurse.phone}`;
    }
  };

  const handleWhatsApp = () => {
    if (nurse?.whatsapp_number || nurse?.phone) {
      const number = (nurse.whatsapp_number || nurse.phone).replace(/[^0-9]/g, "");
      const formattedNumber = number.startsWith("0") ? "92" + number.slice(1) : number;
      window.open(`https://wa.me/${formattedNumber}?text=Hi, I found your profile on MyPakLabs and would like to book a home nursing visit.`, "_blank");
    }
  };

  const handleSubmitBooking = async () => {
    if (!nurse) return;

    if (nurse.status === "suspended") {
      toast.error("This nurse is currently suspended and cannot accept bookings.");
      return;
    }

    if (!bookingForm.patient_name || !bookingForm.patient_phone || bookingForm.services_needed.length === 0) {
      toast.error("Please fill all required fields");
      return;
    }
    const onLeave = visits.map((visit) => leaveOn(nurse.leave_days, visit.date)).find(Boolean);
    const problem = visitsProblem(visits)
      || (onLeave ? `The nurse is on leave ${leaveLabel(onLeave)} (${onLeave.reason}). Choose another date.` : null)
      || (visits.some((visit) => !availableVisitTimes(nurse, visit.date).includes(visit.time))
        ? "Choose a time within the nurse’s available days and hours." : null)
      || (visits.some((visit) => overlapsBooked(visit.time, slotLength(nurse.slot_minutes), takenTimes[visit.date] || []))
        ? "One of these times is already booked. Please choose another time." : null);
    if (problem) {
      toast.error(problem);
      return;
    }
    if (pricePerVisit <= 0) {
      toast.error("Please enter your offer for one visit");
      return;
    }

    if (!user) {
      toast.error("Please sign in with Google to book a nurse");
      navigate("/auth");
      return;
    }

    setSubmittingBooking(true);
    try {
      // Generate unique booking ID
      const uniqueId = await generateBookingUniqueId('nurse');

      const ordered = [...visits].sort(
        (a, b) => (visitStart(a.date, a.time)?.getTime() ?? 0) - (visitStart(b.date, b.time)?.getTime() ?? 0));
      const groupId = crypto.randomUUID();
      const nurseAccount = (nurse as any).firebase_uid ?? (nurse as any).user_id ?? null;
      let prescriptionFile: string | null = null;
      if (prescription) {
        try {
          prescriptionFile = await uploadFile(prescriptionPath(user.id, nurseAccount, prescription.name), prescription);
        } catch (uploadError) {
          console.error("Prescription upload failed:", uploadError);
          throw new Error("The prescription could not be uploaded. Choose a picture or PDF of up to 2 MB.");
        }
      }
      const { error } = await createNurseVisits(ordered.map((visit, index) => ({
        nurse_id: nurse.id,
        nurse_user_id: (nurse as any).firebase_uid ?? (nurse as any).user_id ?? null,
        patient_id: user.id,
        patient_name: bookingForm.patient_name.trim(),
        patient_phone: bookingForm.patient_phone.trim(),
        patient_address: bookingForm.patient_address.trim() || null,
        patient_lat: position?.lat ?? null,
        patient_lng: position?.lng ?? null,
        service_needed: serviceLabel(bookingForm.services_needed),
        services_needed: bookingForm.services_needed,
        prescription_path: prescriptionFile,
        prescription_name: prescriptionFile ? prescription!.name.slice(0, 120) : null,
        preferred_date: visit.date,
        preferred_time: visit.time,
        duration_minutes: slotLength(nurse.slot_minutes),
        notes: bookingForm.notes || null,
        unique_id: ordered.length > 1 ? `${uniqueId}-${index + 1}` : uniqueId,
        group_id: groupId,
        visit_number: index + 1,
        total_visits: ordered.length,
        offered_price: pricePerVisit,
        offer_total: offerTotal(pricePerVisit, ordered.length),
      })));

      if (error) throw error;

      // Send email notification to admin and customer
      const authUser = user;
      sendAdminEmailNotification({
        type: 'nurse_booking',
        bookingId: uniqueId,
        patientName: bookingForm.patient_name,
        patientPhone: bookingForm.patient_phone,
        patientEmail: authUser?.email || undefined,
        patientAge: userProfile?.age || undefined,
        patientGender: userProfile?.gender || undefined,
        patientCity: userProfile?.city || undefined,
        nurseId: nurse.id,
        nurseName: nurse.full_name,
        serviceNeeded: serviceLabel(bookingForm.services_needed),
        preferredDate: ordered.map((visit) => `${visitDay(visit.date)} ${visit.time}`).join("; "),
        preferredTime: ordered.length > 1 ? `${ordered.length} visits` : ordered[0].time,
        serviceFee: offerTotal(pricePerVisit, ordered.length),
      } as any).catch(console.error);

      // Award wallet credits for booking
      if (walletEnabled && user) {
        try {
          await addCredits.mutateAsync({
            credits: creditsPerBooking,
            serviceType: "nursing_booking",
            referenceId: uniqueId,
            description: `Nurse booking with ${nurse.full_name}`,
          });
          toast.success(`🎉 You earned ${creditsPerBooking} wallet credits!`);
        } catch (e) {
          console.error("Failed to add wallet credits:", e);
        }
      }

      toast.success(ordered.length > 1
        ? `${ordered.length} visits requested! The nurse will review your offer.`
        : "Booking request submitted! The nurse will review your offer.");
      setVisits([{ date: "", time: "" }]);
      setTakenTimes({});
      setShowBookingDialog(false);
      // Reset form but keep profile-based data for next booking
      setBookingForm({
        patient_name: userProfile?.full_name || "",
        patient_phone: userProfile?.phone || "",
        patient_address: "",
        services_needed: [],
        preferred_date: "",
        preferred_time: "",
        notes: "",
      });
      setPosition(null);
      setPrescription(null);
    } catch (error: any) {
      toast.error(error.message || "Failed to submit booking");
    } finally {
      setSubmittingBooking(false);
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
            <h2 className="text-lg font-semibold mb-2">Nurse not found</h2>
            <p className="text-sm text-muted-foreground mb-4">
              This nurse profile may have been removed or is not available.
            </p>
            <Link to="/find-nurses">
              <Button>Browse Nurses</Button>
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-16 pb-8">
        {/* Header */}
        <div className="bg-rose-600 text-white py-6">
          <div className="container mx-auto px-4">
            <Link to="/find-nurses" className="inline-flex items-center gap-1 text-white/80 hover:text-white text-xs mb-4">
              <ArrowLeft className="w-3 h-3" />
              Back to Nurses
            </Link>
            
            <div className="flex flex-col md:flex-row gap-4 items-start">
              <div className="w-24 h-24 rounded-full bg-white/10 flex items-center justify-center overflow-hidden flex-shrink-0">
                {nurse.photo_url ? (
                  <img 
                    src={nurse.photo_url} 
                    alt={nurse.full_name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Heart className="w-10 h-10 text-white/60" />
                )}
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl font-bold">{nurse.full_name}</h1>
                  {nurse.status === "suspended" ? (
                    <Badge className="bg-orange-500 text-white hover:bg-orange-500">
                      <AlertCircle className="w-3 h-3 mr-1" />
                      Suspended
                    </Badge>
                  ) : (
                    <Badge className="bg-white/20 text-white">
                      <CheckCircle className="w-3 h-3 mr-1" />
                      PNC Verified
                    </Badge>
                  )}
                </div>
                <p className="text-sm text-white/80 mt-1">{nurse.qualification}</p>
                <div className="flex items-center gap-4 mt-2 flex-wrap">
                  <div className="flex items-center gap-1 text-xs">
                    <MapPin className="w-3 h-3" />
                    {nurse.city}{nurse.area_of_service ? `, ${nurse.area_of_service}` : ""}
                  </div>
                  <div className="flex items-center gap-1 text-xs">
                    <Star className="w-3 h-3 fill-yellow-400 text-yellow-400" />
                    {nurse.rating || "New"} ({nurse.review_count || 0} reviews)
                  </div>
                  <div className="flex items-center gap-1 text-xs">
                    <Award className="w-3 h-3" />
                    {nurse.experience_years} years experience
                  </div>
                </div>
                {nurse.status !== "suspended" && nurse.emergency_available && (
                  <Badge variant="destructive" className="mt-2">
                    <AlertCircle className="w-3 h-3 mr-1" />
                    Available for Emergency
                  </Badge>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="container mx-auto px-4 py-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Main Content */}
            <div className="lg:col-span-2 space-y-4">
              {/* Services Offered */}
              <Card>
                <CardHeader className="py-3">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Syringe className="w-4 h-4 text-rose-600" />
                    Services Offered
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="flex flex-wrap gap-2">
                    {nurse.services_offered?.map((service, idx) => (
                      <Badge key={idx} variant="secondary" className="text-xs">
                        <CheckCircle className="w-3 h-3 mr-1 text-green-600" />
                        {service}
                      </Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Department Experience */}
              {nurse.department_experience?.length > 0 && (
                <Card>
                  <CardHeader className="py-3">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <Award className="w-4 h-4 text-rose-600" />
                      Department Experience
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <div className="flex flex-wrap gap-2">
                      {nurse.department_experience.map((dept, idx) => (
                        <Badge key={idx} variant="outline" className="text-xs">
                          {dept}
                        </Badge>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Hospital Affiliations */}
              {hospitals.length > 0 && (
                <Card>
                  <CardHeader className="py-3">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-rose-600" />
                      Hospital Experience
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <HospitalBadges hospitals={hospitals} showDepartment />
                  </CardContent>
                </Card>
              )}

              {/* Certifications */}
              {nurse.certifications?.length > 0 && (
                <Card>
                  <CardHeader className="py-3">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <Award className="w-4 h-4 text-rose-600" />
                      Certifications
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <div className="flex flex-wrap gap-2">
                      {nurse.certifications.map((cert, idx) => (
                        <Badge key={idx} className="text-xs bg-green-100 text-green-700">
                          <CheckCircle className="w-3 h-3 mr-1" />
                          {cert}
                        </Badge>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Availability */}
              <Card>
                <CardHeader className="py-3">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-rose-600" />
                    Availability
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0 space-y-3">
                  <div>
                    <p className="text-xs text-muted-foreground mb-2">Available Days</p>
                    <div className="flex flex-wrap gap-1.5">
                      {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day, idx) => {
                        const fullDay = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][idx];
                        const isAvailable = nurse.available_days?.includes(fullDay);
                        return (
                          <div
                            key={day}
                            className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-medium ${
                              isAvailable
                                ? "bg-rose-100 text-rose-700"
                                : "bg-muted text-muted-foreground"
                            }`}
                          >
                            {day}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  {upcomingLeave(nurse.leave_days).length > 0 && (
                    <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-amber-900" data-testid="nurse-leave">
                      <p className="text-xs font-semibold mb-1">
                        {leaveOn(nurse.leave_days, pakistanToday()) ? "On leave now" : "Upcoming leave"}
                      </p>
                      <ul className="space-y-1">
                        {upcomingLeave(nurse.leave_days).map((item, idx) => (
                          <li key={idx} className="text-xs">
                            <span className="font-medium">{leaveLabel(item)}</span>{item.reason ? ` — ${item.reason}` : ""}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div>
                    <p className="text-xs text-muted-foreground mb-2">Available Times (PKT) · each visit {slotLength(nurse.slot_minutes)} minutes</p>
                    <div className="flex flex-wrap gap-2">
                      {nurse.available_shifts?.map((shift, idx) => (
                        <Badge key={idx} variant="outline" className="text-xs">
                          <Clock className="w-3 h-3 mr-1" />
                          {shift}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Languages */}
              {nurse.languages_spoken?.length > 0 && (
                <Card>
                  <CardHeader className="py-3">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <Globe className="w-4 h-4 text-rose-600" />
                      Languages Spoken
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <div className="flex flex-wrap gap-2">
                      {nurse.languages_spoken.map((lang, idx) => (
                        <Badge key={idx} variant="secondary" className="text-xs">
                          {lang}
                        </Badge>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Sidebar - Booking Card */}
            <div className="lg:col-span-1">
              <Card className="sticky top-20">
                <CardHeader className="py-3">
                  <CardTitle className="text-sm">Book Single or Multiple Visits</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-sm text-muted-foreground">Choose up to 7 visits, each with its own date and time. Your total updates for all visits.</p>
                  {/* Pricing */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between p-3 bg-rose-50 rounded-lg">
                      <span className="text-xs text-muted-foreground">Per Visit</span>
                      <span className="text-lg font-bold text-rose-600">
                        PKR {nurse.per_visit_fee?.toLocaleString()}
                      </span>
                    </div>
                    {nurse.per_hour_fee && (
                      <div className="flex items-center justify-between p-2 border rounded-lg">
                        <span className="text-xs text-muted-foreground">Per Hour</span>
                        <span className="text-sm font-semibold">
                          PKR {nurse.per_hour_fee.toLocaleString()}
                        </span>
                      </div>
                    )}
                    {nurse.monthly_package_fee && (
                      <div className="flex items-center justify-between p-2 border rounded-lg">
                        <span className="text-xs text-muted-foreground">Monthly Package</span>
                        <span className="text-sm font-semibold">
                          PKR {nurse.monthly_package_fee.toLocaleString()}
                        </span>
                      </div>
                    )}
                    {nurse.fee_negotiable && (
                      <p className="text-[10px] text-center text-muted-foreground">
                        * Fee is negotiable
                      </p>
                    )}
                  </div>

                  {/* Service Area Visualization */}
                  <div className="p-4 bg-muted/50 rounded-lg">
                    <div className="flex items-center gap-2 text-xs font-medium mb-3">
                      <MapPin className="w-4 h-4 text-rose-600" />
                      <span>Service Coverage Area</span>
                    </div>
                    <div className="relative flex items-center justify-center">
                      {/* Radius visualization */}
                      <div className="relative w-40 h-40">
                        {/* Outer ring - max coverage */}
                        <div 
                          className="absolute inset-0 rounded-full border-2 border-dashed border-rose-200 bg-rose-50/30"
                          style={{
                            animation: "pulse 3s ease-in-out infinite"
                          }}
                        />
                        {/* Middle ring */}
                        <div 
                          className="absolute rounded-full border border-rose-300/50 bg-rose-100/40"
                          style={{
                            top: "15%",
                            left: "15%",
                            right: "15%",
                            bottom: "15%"
                          }}
                        />
                        {/* Inner ring - core area */}
                        <div 
                          className="absolute rounded-full bg-rose-200/60"
                          style={{
                            top: "30%",
                            left: "30%",
                            right: "30%",
                            bottom: "30%"
                          }}
                        />
                        {/* Center point - nurse location */}
                        <div 
                          className="absolute rounded-full bg-rose-600 shadow-lg flex items-center justify-center"
                          style={{
                            top: "50%",
                            left: "50%",
                            transform: "translate(-50%, -50%)",
                            width: "36px",
                            height: "36px"
                          }}
                        >
                          <Heart className="w-4 h-4 text-white" />
                        </div>
                        {/* Radius label */}
                        <div 
                          className="absolute text-[10px] font-bold text-rose-600 bg-white px-1.5 py-0.5 rounded shadow-sm"
                          style={{
                            top: "4px",
                            right: "4px"
                          }}
                        >
                          {nurse.home_visit_radius || 10} km
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 text-center space-y-1">
                      <p className="text-sm font-medium text-rose-700">
                        {nurse.city}
                        {nurse.area_of_service ? ` - ${nurse.area_of_service}` : ""}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        Home visits available within {nurse.home_visit_radius || 10} km radius
                      </p>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  {nurse.status === "suspended" ? (
                    <div className="p-3 rounded-lg border border-orange-300 bg-orange-50 text-orange-800 text-xs flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                      <div>
                        <p className="font-semibold mb-0.5">Profile Suspended</p>
                        <p>This nurse is temporarily suspended and is not accepting new bookings or calls. Please choose another nurse.</p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <Button 
                        className="w-full bg-rose-600 hover:bg-rose-700" 
                        onClick={() => setShowBookingDialog(true)}
                      >
                        <CalendarPlus className="w-4 h-4 mr-2" />
                        Book Home Visit
                      </Button>
                      <Button 
                        variant="outline"
                        className="w-full" 
                        onClick={handleCall}
                      >
                        <Phone className="w-4 h-4 mr-2" />
                        Call Now
                      </Button>
                      <Button 
                        variant="outline" 
                        className="w-full border-green-600 text-green-600 hover:bg-green-50"
                        onClick={handleWhatsApp}
                      >
                        <MessageCircle className="w-4 h-4 mr-2" />
                        WhatsApp
                      </Button>
                    </div>
                  )}

                  {/* Booking Dialog */}
                  <Dialog open={showBookingDialog} onOpenChange={setShowBookingDialog}>
                    <DialogContent className="max-w-lg max-h-[85dvh] overflow-y-auto">
                      <DialogHeader>
                        <DialogTitle className="text-base">Book Single or Multiple Visits</DialogTitle>
                      </DialogHeader>
                      <div className="space-y-3">
                        <div className="space-y-2">
                          <Label className="text-xs">Visits * <span className="text-muted-foreground">(date and time of each visit)</span></Label>
                          {visits.map((visit, index) => {
                            const today = pakistanToday();
                            const taken = takenTimes[visit.date] || [];
                            return (
                              <div key={index} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-center" data-testid={`visit-${index + 1}`}>
                                <Input
                                  type="date"
                                  aria-label={`Visit ${index + 1} date`}
                                  value={visit.date}
                                  onChange={(e) => setVisit(index, { date: e.target.value, time: "" })}
                                  min={today}
                                  className="text-xs h-8"
                                />
                                <Select value={visit.time} onValueChange={(v) => setVisit(index, { time: v })} disabled={!visit.date}>
                                  <SelectTrigger className="text-xs h-8" aria-label={`Visit ${index + 1} time`}>
                                    <SelectValue placeholder="Time" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {availableVisitTimes(nurse, visit.date).map((time) => {
                                      const start = visit.date ? visitStart(visit.date, time) : null;
                                      const past = !!start && start.getTime() <= Date.now();
                                      const chosen = visits.some((other, i) => i !== index && other.date === visit.date && other.time === time);
                                      const booked = overlapsBooked(time, slotLength(nurse.slot_minutes), taken);
                                      return (
                                        <SelectItem key={time} value={time} disabled={past || chosen || booked} className="text-xs">
                                          {time}{booked ? " — booked" : ""}
                                        </SelectItem>
                                      );
                                    })}
                                    {availableVisitTimes(nurse, visit.date).length === 0 && <p className="p-2 text-xs text-muted-foreground">
                                      {leaveOn(nurse.leave_days, visit.date) ? `On leave — ${leaveOn(nurse.leave_days, visit.date)!.reason}. Choose another date.` : "Not available on this day. Choose another date."}
                                    </p>}
                                  </SelectContent>
                                </Select>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  aria-label={`Remove visit ${index + 1}`}
                                  disabled={visits.length === 1}
                                  onClick={() => setVisits((current) => current.filter((_, i) => i !== index))}
                                >
                                  <X className="w-4 h-4" />
                                </Button>
                                {visit.date && visit.time && (
                                  <p className="col-span-3 text-[11px] text-muted-foreground -mt-1">
                                    Visit {index + 1}: {visitDay(visit.date)} at {visit.time}
                                  </p>
                                )}
                              </div>
                            );
                          })}
                          <p className="text-xs text-muted-foreground">All times are Pakistan time (PKT). Add a separate date and time for every visit.</p>
                          {visits.length < MAX_VISITS && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="w-full text-xs h-8"
                              onClick={() => setVisits((current) => [...current, { date: "", time: "" }])}
                            >
                              <CalendarPlus className="w-4 h-4 mr-1" />
                              Add another visit
                            </Button>
                          )}
                        </div>

                        <div>
                          <Label className="text-xs">Your Name *</Label>
                          <Input
                            value={bookingForm.patient_name}
                            onChange={(e) => setBookingForm(prev => ({ ...prev, patient_name: e.target.value }))}
                            placeholder="Enter your full name"
                            className="text-xs h-8"
                          />
                        </div>
                        <div>
                          <Label className="text-xs">
                            Phone Number * <span className="text-muted-foreground">(from your profile)</span>
                          </Label>
                          <Input
                            value={bookingForm.patient_phone}
                            onChange={(e) => setBookingForm(prev => ({ ...prev, patient_phone: e.target.value }))}
                            placeholder="03XX-XXXXXXX"
                            className="text-xs h-8"
                          />
                        </div>
                        <div>
                          <Label className="text-xs" htmlFor="visit-address">Address</Label>
                          <Input
                            id="visit-address"
                            value={bookingForm.patient_address}
                            onChange={(e) => setBookingForm(prev => ({ ...prev, patient_address: e.target.value }))}
                            placeholder="Your home address for visit"
                            maxLength={300}
                            className="text-xs h-8"
                          />
                          <div className="flex flex-wrap items-center gap-2 mt-1.5">
                            <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={fetchLocation} disabled={locating}>
                              {locating ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <MapPin className="w-3 h-3 mr-1" />}
                              {position ? "Update my GPS location" : "Use my current GPS location"}
                            </Button>
                            {position && (
                              <>
                                <a
                                  href={mapsLink({ patient_lat: position.lat, patient_lng: position.lng })!}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs text-primary hover:underline"
                                >
                                  View on Google Maps
                                </a>
                                <button type="button" className="text-xs text-muted-foreground hover:underline" onClick={() => setPosition(null)}>
                                  Remove
                                </button>
                              </>
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground mt-1">
                            {position ? "Location saved. The nurse can open it in Google Maps for directions." : "Add your GPS location so the nurse can find your home easily."}
                          </p>
                        </div>
                        <div>
                          <Label className="text-xs">Service Needed * <span className="text-muted-foreground">(choose one or more)</span></Label>
                          <div className="mt-1 grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto rounded-md border p-2">
                            {nurse.services_offered?.map((service) => (
                              <label key={service} className="flex items-center gap-2 text-xs cursor-pointer">
                                <Checkbox
                                  checked={bookingForm.services_needed.includes(service)}
                                  onCheckedChange={() => toggleService(service)}
                                />
                                {service}
                              </label>
                            ))}
                          </div>
                          {bookingForm.services_needed.length > 0 && (
                            <p className="text-[11px] text-muted-foreground mt-1">
                              {bookingForm.services_needed.length} selected: {serviceLabel(bookingForm.services_needed)}
                            </p>
                          )}
                        </div>
                        <div>
                          <Label className="text-xs" htmlFor="visit-prescription">Prescription <span className="text-muted-foreground">(optional, picture or PDF, up to 2 MB)</span></Label>
                          <Input
                            id="visit-prescription"
                            type="file"
                            accept="image/*,application/pdf"
                            className="text-xs h-8"
                            onChange={(e) => { choosePrescription(e.target.files?.[0]); e.target.value = ""; }}
                          />
                          {prescription && (
                            <p className="text-[11px] text-muted-foreground mt-1 flex items-center gap-2">
                              Attached: {prescription.name}
                              <button type="button" className="hover:underline" onClick={() => setPrescription(null)}>Remove</button>
                            </p>
                          )}
                        </div>
                        <div>
                          <Label className="text-xs" htmlFor="visit-offer">Your offer for one visit (PKR) *</Label>
                          <Input
                            id="visit-offer"
                            type="number"
                            min={1}
                            value={offer}
                            onChange={(e) => setOffer(e.target.value)}
                            disabled={nurse.fee_negotiable === false}
                            className="text-xs h-8"
                          />
                          <div className="flex items-center justify-between mt-2 p-2 rounded-md bg-muted text-xs">
                            <span>{visits.length} {visits.length === 1 ? "visit" : "visits"} × PKR {pricePerVisit.toLocaleString()}</span>
                            <span className="font-semibold" data-testid="offer-total">
                              Total PKR {offerTotal(pricePerVisit, visits.length).toLocaleString()}
                            </span>
                          </div>
                          {nurse.fee_negotiable === false && (
                            <p className="text-[11px] text-muted-foreground mt-1">This nurse's fee is fixed.</p>
                          )}
                        </div>
                        <div>
                          <Label className="text-xs">Additional Notes</Label>
                          <Textarea
                            value={bookingForm.notes}
                            onChange={(e) => setBookingForm(prev => ({ ...prev, notes: e.target.value }))}
                            placeholder="Any specific requirements or health conditions..."
                            className="text-xs"
                            rows={2}
                          />
                        </div>
                        <Button 
                          className="w-full bg-rose-600 hover:bg-rose-700"
                          onClick={handleSubmitBooking}
                          disabled={submittingBooking}
                        >
                          {submittingBooking ? (
                            <>
                              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                              Submitting...
                            </>
                          ) : (
                            <>
                              <CheckCircle className="w-4 h-4 mr-2" />
                              Submit Booking Request
                            </>
                          )}
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default NurseDetail;
