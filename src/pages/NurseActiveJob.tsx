import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useMyNurse } from "@/hooks/useApprovedNurse";
import { readOffer, saveTracking, setJobStatus, watchRequest, watchTracking } from "@/lib/emergencyStore";
import { useAuth } from "@/contexts/AuthContext";
import { useGeolocation } from "@/hooks/useGeolocation";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import {
  MapPin,
  Phone,
  Loader2,
  Navigation,
  CheckCircle2,
  User,
  MessageSquare,
  Play,
  Flag,
  DollarSign,
  AlertTriangle,
  ExternalLink
} from "lucide-react";

interface JobDetails {
  id: string;
  patient_name: string;
  patient_phone: string;
  location_lat: number;
  location_lng: number;
  location_address: string | null;
  house_address: string | null;
  city: string | null;
  services_needed: string[];
  urgency: string;
  notes: string | null;
  status: string;
  created_at: string;
  offer: {
    offered_price: number;
    eta_minutes: number;
  };
}

interface TrackingStatus {
  status: string;
  arrived_at: string | null;
  service_started_at: string | null;
}

const SERVICES_MAP: Record<string, string> = {
  iv_cannula: "IV Cannula",
  injection: "Injection",
  wound_dressing: "Wound Dressing",
  medication_administration: "Medication Administration",
  vital_signs: "Vital Signs Monitoring",
  catheterization: "Catheterization",
  nebulization: "Nebulization",
  blood_sugar: "Blood Sugar Test",
  elderly_care: "Elderly Care",
  post_surgical: "Post-Surgical Care",
};

export default function NurseActiveJob() {
  const { id } = useParams();
  const { user, isLoading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [job, setJob] = useState<JobDetails | null>(null);
  const [tracking, setTracking] = useState<TrackingStatus | null>(null);
  const [trackingLoaded, setTrackingLoaded] = useState(false);
  const [requestRow, setRequestRow] = useState<Record<string, any> | null>(null);
  const [nurseId, setNurseId] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const [isTrackingLocation, setIsTrackingLocation] = useState(false);
  const [watchId, setWatchId] = useState<string | number | null>(null);
  const { getCurrentPosition, watchPosition, clearWatch } = useGeolocation();

  const { nurse: myNurse } = useMyNurse();

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate("/auth");
      return;
    }
    if (myNurse?.id) setNurseId(myNurse.id);
  }, [user, myNurse, authLoading]);

  // The job and the visit steps follow the saved records live.
  useEffect(() => {
    if (!nurseId || !id || !user) return;
    let active = true;

    const stopRequest = watchRequest(id, async (row) => {
      // Only the nurse the patient chose may open the job.
      if (!row || row.accepted_nurse_user_id !== user.id) {
        if (active) { setJob(null); setLoading(false); }
        return;
      }
      setRequestRow(row);
      const offer = row.accepted_offer_id ? await readOffer(row.accepted_offer_id) : null;
      if (!active) return;
      setJob({
        id: row.id,
        patient_name: row.patient_name,
        patient_phone: row.patient_phone,
        location_lat: row.location_lat,
        location_lng: row.location_lng,
        location_address: row.location_address,
        house_address: row.house_address,
        city: row.city,
        services_needed: row.services_needed ?? [],
        urgency: row.urgency,
        notes: row.notes,
        status: row.status,
        created_at: row.created_at,
        offer: { offered_price: offer?.offered_price ?? 0, eta_minutes: offer?.eta_minutes ?? 0 },
      });
      setLoading(false);
    });
    const stopTracking = watchTracking(id, (row) => {
      setTrackingLoaded(true);
      setTracking(row as TrackingStatus | null);
    });

    return () => {
      active = false;
      stopRequest();
      stopTracking();
    };
  }, [nurseId, id, user]);

  const saveStep = (patch: Record<string, unknown>) =>
    requestRow && nurseId && user
      ? saveTracking(requestRow, nurseId, user.id, patch)
      : Promise.resolve({ error: new Error("The job is still loading. Please try again.") });

  // The first time the nurse opens the job, the patient sees "on the way".
  useEffect(() => {
    if (!job || !requestRow || !trackingLoaded || tracking) return;
    if (!["accepted", "in_progress"].includes(job.status)) return;
    void saveStep({ current_lat: job.location_lat, current_lng: job.location_lng, status: "on_way" });
  }, [job, requestRow, trackingLoaded, tracking]);

  // Start continuous location tracking
  const startLocationTracking = async () => {
    if (!nurseId) {
      toast({ title: "Error", description: "Nurse ID not found", variant: "destructive" });
      return;
    }

    setIsTrackingLocation(true);

    // Initial position update
    const position = await getCurrentPosition();
    if (position) {
      await saveStep({ current_lat: position.latitude, current_lng: position.longitude });
    }

    // Continuous tracking
    const wId = await watchPosition(
      async (pos) => {
        await saveStep({ current_lat: pos.latitude, current_lng: pos.longitude });
      },
      (error) => console.error("Watch error:", error)
    );

    if (wId !== null) {
      setWatchId(wId);
      toast({ title: "Live Tracking Started", description: "Patient can now see your location" });
    }
  };

  // Stop location tracking
  const stopLocationTracking = () => {
    clearWatch(watchId);
    setWatchId(null);
    setIsTrackingLocation(false);
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearWatch(watchId);
    };
  }, [watchId, clearWatch]);

  const updateLocation = async () => {
    const position = await getCurrentPosition();
    if (position) {
      await saveStep({ current_lat: position.latitude, current_lng: position.longitude });
    }
  };

  const handleStatusUpdate = async (newStatus: string) => {
    if (!nurseId) return;
    setUpdating(true);

    const updateData: any = { status: newStatus };

    if (newStatus === "arrived") {
      updateData.arrived_at = new Date().toISOString();
    } else if (newStatus === "in_service") {
      updateData.service_started_at = new Date().toISOString();
    }

    // Location is optional — never block status updates if GPS is denied/unavailable
    try {
      const position = await getCurrentPosition();
      if (position) {
        updateData.current_lat = position.latitude;
        updateData.current_lng = position.longitude;
      }
    } catch (e) {
      console.warn("Location unavailable, proceeding without GPS", e);
    }

    const { error } = await saveStep(updateData);

    if (error) {
      setUpdating(false);
      toast({ title: "Error", description: error.message || "Failed to update status", variant: "destructive" });
      return;
    }

    if (newStatus === "in_service" && job?.status === "accepted") {
      const started = await setJobStatus(id!, "in_progress");
      if (started.error) {
        setUpdating(false);
        toast({ title: "Error", description: started.error.message, variant: "destructive" });
        return;
      }
    }

    setUpdating(false);
    toast({ title: `Status updated: ${newStatus.replace("_", " ").toUpperCase()}` });
  };

  const handleComplete = async () => {
    if (!nurseId || !job) return;
    setUpdating(true);

    try {
      const done = await setJobStatus(id!, "completed");
      if (done.error) throw done.error;
      await saveStep({ status: "completed" });

      // Earnings for an emergency job are recorded by staff, never by the nurse.

      setUpdating(false);
      toast({
        title: "Job Completed! 🎉",
        description: "Great work! Your earnings will be added once our team confirms the visit.",
      });
      navigate("/nurse-dashboard");
    } catch (error) {
      console.error('Error completing job:', error);
      setUpdating(false);
      toast({
        title: "Error",
        description: "Failed to complete job. Please try again.",
        variant: "destructive"
      });
    }
  };

  const openInMaps = () => {
    if (!job) return;
    const url = `https://www.google.com/maps/dir/?api=1&destination=${job.location_lat},${job.location_lng}`;
    window.open(url, "_blank");
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!job) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center">
        <AlertTriangle className="w-12 h-12 text-muted-foreground mb-4" />
        <h2 className="text-xl font-semibold">Job not found</h2>
        <Button className="mt-4" onClick={() => navigate("/nurse-dashboard")}>
          Go to Dashboard
        </Button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-blue-50 to-background">
      <Navbar />

      <main className="container mx-auto px-4 py-6 max-w-2xl">
        {/* Status Header */}
        <div className="text-center mb-6">
          <Badge className={
            tracking?.status === "in_service" ? "bg-orange-500" :
            tracking?.status === "arrived" ? "bg-green-500" :
            "bg-blue-500"
          }>
            {tracking?.status === "in_service" ? "🩺 SERVICE IN PROGRESS" :
             tracking?.status === "arrived" ? "📍 ARRIVED" :
             "🚗 ON THE WAY"}
          </Badge>
          <h1 className="text-2xl font-bold mt-2">Active Job</h1>
        </div>

        {/* Patient Info Card */}
        <Card className="mb-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2">
              <User className="w-5 h-5" />
              Patient Details
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold text-lg">{job.patient_name}</p>
                <p className="text-muted-foreground">{job.patient_phone}</p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" asChild>
                  <a href={`tel:${job.patient_phone}`}>
                    <Phone className="w-4 h-4" />
                  </a>
                </Button>
                <Button size="sm" variant="outline" asChild>
                  <a href={`https://wa.me/${job.patient_phone.replace(/[^0-9]/g, '')}`} target="_blank">
                    <MessageSquare className="w-4 h-4" />
                  </a>
                </Button>
              </div>
            </div>

            {/* Patient Address - Enhanced */}
            <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
              <div className="flex items-start gap-2">
                <MapPin className="w-5 h-5 text-blue-600 mt-0.5 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-blue-900 text-sm mb-1">Patient Address</p>
                  
                  {/* House Address - Primary */}
                  {job.house_address && (
                    <p className="text-sm text-blue-800 font-medium mb-1">
                      🏠 {job.house_address}
                    </p>
                  )}
                  
                  {/* City */}
                  {job.city && (
                    <p className="text-sm text-blue-700">📍 {job.city}</p>
                  )}
                  
                  {/* GPS Address */}
                  {job.location_address && (
                    <p className="text-xs text-muted-foreground mt-1">
                      GPS: {job.location_address}
                    </p>
                  )}
                </div>
              </div>
              
              {/* Google Maps Button */}
              <Button
                size="sm"
                className="w-full mt-3 bg-blue-600 hover:bg-blue-700"
                onClick={openInMaps}
              >
                <Navigation className="w-4 h-4 mr-2" />
                Navigate with Google Maps
                <ExternalLink className="w-3 h-3 ml-2" />
              </Button>
            </div>

            <div className="flex flex-wrap gap-1">
              {job.services_needed.map((s) => (
                <Badge key={s} variant="secondary">
                  {SERVICES_MAP[s] || s}
                </Badge>
              ))}
            </div>

            {job.notes && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm">
                <p className="font-medium text-amber-800">Patient Notes:</p>
                <p className="text-amber-700">{job.notes}</p>
              </div>
            )}

            <div className="flex items-center gap-2 pt-2 border-t">
              <DollarSign className="w-5 h-5 text-green-600" />
              <span className="font-bold text-lg text-green-600">
                PKR {job.offer.offered_price.toLocaleString()}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Status Actions */}
        <Card className="mb-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">Update Status</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {/* Live Tracking Control */}
              <div className={`p-4 rounded-lg ${isTrackingLocation ? "bg-green-50 border-2 border-green-300" : "bg-amber-50 border-2 border-amber-200"}`}>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    {isTrackingLocation ? (
                      <>
                        <span className="relative flex h-3 w-3">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-3 w-3 bg-green-500"></span>
                        </span>
                        <span className="font-medium text-green-700">Live Tracking Active</span>
                      </>
                    ) : (
                      <>
                        <Navigation className="w-5 h-5 text-amber-600" />
                        <span className="font-medium text-amber-700">Start Live Tracking</span>
                      </>
                    )}
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mb-3">
                  {isTrackingLocation 
                    ? "Patient can see your real-time location on the map" 
                    : "Start sharing your location so patient can track your arrival"}
                </p>
                <Button 
                  size="sm" 
                  className={isTrackingLocation ? "bg-red-500 hover:bg-red-600" : "bg-green-600 hover:bg-green-700"}
                  onClick={isTrackingLocation ? stopLocationTracking : startLocationTracking}
                >
                  <Navigation className="w-4 h-4 mr-1" />
                  {isTrackingLocation ? "Stop Tracking" : "Start Live Tracking"}
                </Button>
              </div>

              {/* On Way - Initial state */}
              <div className={`flex items-center gap-3 p-3 rounded-lg ${!tracking || tracking.status === "on_way" ? "bg-blue-50 border-2 border-blue-200" : "bg-muted"}`}>
                <CheckCircle2 className={`w-6 h-6 ${tracking ? "text-green-500" : "text-blue-500"}`} />
                <div className="flex-1">
                  <p className="font-medium">On the way</p>
                  {!tracking && <p className="text-xs text-muted-foreground">Your starting status</p>}
                </div>
              </div>

              {/* Arrived */}
              <div className={`flex items-center gap-3 p-3 rounded-lg ${tracking?.status === "arrived" ? "bg-green-50 border-2 border-green-200" : "bg-muted"}`}>
                <CheckCircle2 className={`w-6 h-6 ${tracking?.status === "arrived" || tracking?.status === "in_service" ? "text-green-500" : "text-gray-300"}`} />
                <div className="flex-1">
                  <p className="font-medium">Arrived</p>
                  {tracking?.arrived_at && (
                    <p className="text-xs text-muted-foreground">
                      {new Date(tracking.arrived_at).toLocaleTimeString()}
                    </p>
                  )}
                </div>
                {tracking?.status === "on_way" && (
                  <Button
                    size="sm"
                    className="bg-green-600 hover:bg-green-700"
                    onClick={() => handleStatusUpdate("arrived")}
                    disabled={updating}
                  >
                    {updating ? <Loader2 className="w-4 h-4 animate-spin" /> : "Mark Arrived"}
                  </Button>
                )}
              </div>

              {/* In Service */}
              <div className={`flex items-center gap-3 p-3 rounded-lg ${tracking?.status === "in_service" ? "bg-orange-50 border-2 border-orange-200" : "bg-muted"}`}>
                <Play className={`w-6 h-6 ${tracking?.status === "in_service" ? "text-orange-500" : "text-gray-300"}`} />
                <div className="flex-1">
                  <p className="font-medium">Service Started</p>
                  {tracking?.service_started_at && (
                    <p className="text-xs text-muted-foreground">
                      {new Date(tracking.service_started_at).toLocaleTimeString()}
                    </p>
                  )}
                </div>
                {tracking?.status === "arrived" && (
                  <Button
                    size="sm"
                    className="bg-orange-500 hover:bg-orange-600"
                    onClick={() => handleStatusUpdate("in_service")}
                    disabled={updating}
                  >
                    {updating ? <Loader2 className="w-4 h-4 animate-spin" /> : "Start Service"}
                  </Button>
                )}
              </div>

              {/* Complete */}
              {tracking?.status === "in_service" && (
                <Button
                  className="w-full bg-emerald-600 hover:bg-emerald-700"
                  size="lg"
                  onClick={handleComplete}
                  disabled={updating}
                >
                  {updating ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <Flag className="w-5 h-5 mr-2" />
                      Mark Service Complete
                    </>
                  )}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Help */}
        <div className="text-center text-sm text-muted-foreground">
          Need help? Contact support at <a href="tel:+923167523434" className="font-medium text-primary hover:underline">03167523434</a>
        </div>
      </main>

      <Footer />
    </div>
  );
}
