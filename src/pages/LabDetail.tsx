import { invokeFunction } from "@/lib/invokeFunction";
import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import TestSelector from "@/components/labs/TestSelector";
import PrescriptionUploader from "@/components/labs/PrescriptionUploader";
import BranchesSection from "@/components/labs/BranchesSection";
import HealthPackagesSection from "@/components/labs/HealthPackagesSection";
import WalletRedemption from "@/components/wallet/WalletRedemption";
import CollectionChoice, { type CollectionMode } from "@/components/labs/CollectionChoice";
import { createLabOrder, SLOT_TAKEN } from "@/lib/bookingStore";
import { collectionCharge, collectionProblem, dayLabel, slotLabel, type CollectionDetails } from "@/lib/labCollection";
import { useQueryClient } from "@tanstack/react-query";
import { usePrescriptionUpload } from "@/hooks/usePrescriptionUpload";
import { useAuth } from "@/contexts/AuthContext";
import { useWallet } from "@/hooks/useWallet";
import { supabase } from "@/integrations/supabase/client";
import { fdb } from "@/lib/firestoreDb";
import { generateLabId } from "@/utils/generateLabId";
import { sendAdminEmailNotification } from "@/utils/adminNotifications";
import { cn } from "@/lib/utils";
import {
  ArrowLeft,
  Star,
  MapPin,
  Phone,
  Clock,
  Shield,
  FileText,
  ShoppingCart,
  CheckCircle,
  Download,
  Copy,
  Sparkles,
  Loader2,
  ExternalLink,
  Mail,
  Building2,
  ChevronDown,
  Search,
  Map,
  Wallet,
  Package,
  Hourglass,
  Home,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { toast } from "sonner";

interface Branch {
  id: string;
  city: string;
  name: string;
  address: string;
  phone: string;
  email?: string;
  google_maps_url?: string;
  timing?: string;
}

interface Lab {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logo_url: string | null;
  cover_image_url: string | null;
  discount_percentage: number | null;
  rating: number | null;
  review_count: number | null;
  cities: string[] | null;
  branches: Branch[];
  popular_tests: string[] | null;
  opening_time: string | null;
  closing_time: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  home_collection_enabled?: boolean | null;
  home_collection_charge?: number | null;
  home_collection_days?: string[] | null;
  home_collection_start?: string | null;
  home_collection_end?: string | null;
  home_collection_slot_minutes?: number | null;
}

interface LabTest {
  id: string;
  test_id: string;
  price: number;
  discounted_price: number | null;
  is_available: boolean | null;
  tests: {
    id: string;
    name: string;
    category: string | null;
    description: string | null;
    sample_type: string | null;
    turnaround_time: string | null;
  } | null;
}

interface TestItem {
  id: string;
  name: string;
  category: string | null;
  description: string | null;
  originalPrice: number;
  discountedPrice: number;
  discount: number;
}

interface SelectedPackage {
  id: string;
  name: string;
  description: string | null;
  original_price: number;
  discount_percentage: number;
  discounted_price: number;
  tests_included: { name: string; details?: string }[];
  is_featured: boolean;
}

const LabDetail = () => {
  const { id, slug } = useParams<{ id?: string; slug?: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { uploadPrescription, isUploading } = usePrescriptionUpload();
  const { addCredits, deductCredits, creditsPerBooking, isEnabled: walletEnabled } = useWallet();
  const queryClient = useQueryClient();
  const [isBooking, setIsBooking] = useState(false);
  const [collectionMode, setCollectionMode] = useState<CollectionMode>("visit");
  const [collection, setCollection] = useState<CollectionDetails>({
    patient_name: "", patient_phone: "", patient_age: "", patient_gender: "", patient_address: "",
    patient_lat: null, patient_lng: null, collection_date: "", collection_time: "",
  });
  
  const [lab, setLab] = useState<Lab | null>(null);
  const [tests, setTests] = useState<TestItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedTests, setSelectedTests] = useState<string[]>([]);
  const [selectedPackages, setSelectedPackages] = useState<SelectedPackage[]>([]);
  const [prescriptionFile, setPrescriptionFile] = useState<File | null>(null);
  const [bookingConfirmed, setBookingConfirmed] = useState(false);
  const [uniqueId, setUniqueId] = useState("");
  const [isSavingPrescription, setIsSavingPrescription] = useState(false);
  const [prescriptionSaved, setPrescriptionSaved] = useState(false);
  const [walletDiscount, setWalletDiscount] = useState(0);
  const [walletCreditsUsed, setWalletCreditsUsed] = useState(0);
  const [userProfile, setUserProfile] = useState<{
    full_name: string | null;
    phone: string | null;
    city: string | null;
    age: number | null;
    gender: string | null;
  } | null>(null);

  // Fetch user profile when user is logged in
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
        // Start the home collection form from the person's own profile; they can change it for a relative.
        setCollection((current) => ({
          ...current,
          patient_name: current.patient_name || data.full_name || "",
          patient_phone: current.patient_phone || data.phone || "",
          patient_age: current.patient_age || (data.age != null ? String(data.age) : ""),
          patient_gender: current.patient_gender || (["male", "female", "other"].includes(String(data.gender ?? "").toLowerCase()) ? String(data.gender).toLowerCase() : ""),
        }));
      }
    };
    
    fetchUserProfile();
  }, [user]);

  // Get the identifier (either id or slug)
  const labIdentifier = id || slug;

  useEffect(() => {
    if (labIdentifier) {
      fetchLabData();
    } else {
      setIsLoading(false);
    }
  }, [labIdentifier]);

  const fetchLabData = async () => {
    try {
      // Fetch lab details - try by id first, then by slug, then by name
      let labData = null;
      let labError = null;

      // Check if identifier looks like a UUID
      const isUUID = labIdentifier && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(labIdentifier);

      if (isUUID) {
        const result = await supabase
          .from("labs")
          .select("*")
          .eq("id", labIdentifier)
          .eq("is_active", true)
          .maybeSingle();
        labData = result.data;
        labError = result.error;
      } else {
        // Try by slug first
        const slugResult = await supabase
          .from("labs")
          .select("*")
          .eq("slug", labIdentifier)
          .eq("is_active", true)
          .maybeSingle();
        
        if (slugResult.data) {
          labData = slugResult.data;
          labError = slugResult.error;
        } else {
          // Fallback: try case-insensitive slug match
          const ilikeSluResult = await supabase
            .from("labs")
            .select("*")
            .ilike("slug", labIdentifier || "")
            .eq("is_active", true)
            .maybeSingle();
          
          labData = ilikeSluResult.data;
          labError = ilikeSluResult.error;
        }
      }

      if (labError) throw labError;
      if (!labData) {
        setIsLoading(false);
        return;
      }

      // Transform branches from JSON
      const transformedLab = {
        ...labData,
        branches: Array.isArray(labData.branches) ? (labData.branches as unknown as Branch[]) : []
      };
      
      setLab(transformedLab);
      const discount = labData.discount_percentage || 0;

      // Fetch lab tests with test details
      const { data: labTestsData, error: testsError } = await supabase
        .from("lab_tests")
        .select(`
          id,
          test_id,
          price,
          discounted_price,
          is_available,
          tests:test_id (
            id,
            name,
            category,
            description,
            sample_type,
            turnaround_time
          )
        `)
        .eq("lab_id", labData.id)
        .eq("is_available", true);

      if (testsError) throw testsError;

      // Transform lab tests to the format expected by TestSelector
      const transformedTests: TestItem[] = (labTestsData || [])
        .filter((lt: any) => lt.tests)
        .map((lt: any) => ({
          id: lt.test_id,
          name: lt.tests.name,
          category: lt.tests.category,
          description: lt.tests.description,
          originalPrice: lt.price,
          discountedPrice: lt.discounted_price || Math.round(lt.price * (1 - discount / 100)),
          discount: discount,
        }));

      setTests(transformedTests);
    } catch (error) {
      console.error("Error fetching lab data:", error);
      toast.error("Failed to load lab details");
    } finally {
      setIsLoading(false);
    }
  };

  // Use the lab-based ID generator
  const generateUniqueIdForLab = async (): Promise<string> => {
    return await generateLabId();
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="container mx-auto px-4 pt-24 flex items-center justify-center min-h-[50vh]">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      </div>
    );
  }

  if (!lab) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="container mx-auto px-4 pt-24 text-center">
          <div className="w-20 h-20 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
            <Building2 className="w-10 h-10 text-muted-foreground" />
          </div>
          <h1 className="text-2xl font-bold mb-2 text-foreground">Lab Not Found</h1>
          <p className="text-muted-foreground mb-6">
            The lab you're looking for doesn't exist or may have been removed.
          </p>
          <Button onClick={() => navigate("/labs")}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Browse All Labs
          </Button>
        </div>
        <Footer />
      </div>
    );
  }

  const discount = lab.discount_percentage || 0;
  const branches = Array.isArray(lab.branches) ? lab.branches as any[] : [];
  const cities = lab.cities || [];

  const selectedTestItems = tests.filter((t) => selectedTests.includes(t.id));
  const testsOriginal = selectedTestItems.reduce((sum, t) => sum + t.originalPrice, 0);
  const testsDiscounted = selectedTestItems.reduce((sum, t) => sum + t.discountedPrice, 0);
  
  // Calculate package totals - packages can have their own discount
  const packagesOriginal = selectedPackages.reduce((sum, pkg) => sum + (pkg.original_price || pkg.discounted_price), 0);
  const packagesTotal = selectedPackages.reduce((sum, pkg) => sum + pkg.discounted_price, 0);
  const packagesSavings = packagesOriginal - packagesTotal;
  
  // Combined totals
  const totalOriginal = testsOriginal + packagesOriginal;
  const totalDiscounted = testsDiscounted + packagesTotal;
  const totalSavings = (testsOriginal - testsDiscounted) + packagesSavings;
  const finalTotal = Math.max(0, totalDiscounted - walletDiscount);
  // Home sample collection adds the lab's own charge (which may be zero) on top of the discounted tests.
  const isHome = collectionMode === "home" && !!lab.home_collection_enabled;
  const homeCharge = isHome ? collectionCharge(lab) : 0;
  const payTotal = finalTotal + homeCharge;
  
  const hasSelection = selectedTests.length > 0 || selectedPackages.length > 0;

  const handleConfirmBooking = async () => {
    // Get fresh auth state to ensure user is authenticated
    const authUser = user;
    
    if (!authUser) {
      toast.error("Please sign in to book tests");
      navigate("/auth");
      return;
    }

    console.log("Booking attempt by user:", authUser.id, authUser.email);

    if (!hasSelection) {
      toast.error("Please select at least one test or health package");
      return;
    }

    if (isBooking) return;
    if (collectionMode === "home" && !lab.home_collection_enabled) {
      toast.error("This lab is not offering home sample collection right now.");
      return;
    }
    if (isHome) {
      const problem = collectionProblem(lab, collection);
      if (problem) {
        toast.error(problem);
        return;
      }
    }

    // Save order to database
    setIsBooking(true);
    try {
      if (isHome) {
        // The lab may have changed its times or charge since this page was opened.
        const { data: fresh } = await supabase.from("labs")
          .select("home_collection_enabled, home_collection_charge, home_collection_days, home_collection_start, home_collection_end, home_collection_slot_minutes")
          .eq("id", lab.id).maybeSingle();
        const changed = fresh && (collectionCharge(fresh) !== homeCharge || collectionProblem(fresh, collection));
        if (changed) {
          setLab({ ...lab, ...fresh });
          toast.error("The lab changed its home collection times or charge. Please check the details and try again.");
          return;
        }
      }
      const newId = await generateUniqueIdForLab();
      console.log("Generated order ID:", newId);
      setUniqueId(newId);

      const validityDate = new Date();
      validityDate.setDate(validityDate.getDate() + 7);

      // Combine tests and packages into the order
      const orderTests = [
        ...selectedTestItems.map(t => ({
          test_id: t.id,
          test_name: t.name,
          price: t.originalPrice,
          discounted_price: t.discountedPrice,
          type: 'test' as const
        })),
        ...selectedPackages.map(pkg => ({
          test_id: pkg.id,
          test_name: `📦 ${pkg.name}`,
          price: pkg.discounted_price,
          discounted_price: pkg.discounted_price,
          type: 'package' as const,
          tests_included: pkg.tests_included
        }))
      ];

      const orderData = {
        user_id: authUser.id,
        lab_id: lab.id,
        unique_id: newId,
        tests: orderTests,
        original_total: totalOriginal,
        discount_percentage: discount,
        discounted_total: finalTotal,
        validity_date: validityDate.toISOString().split('T')[0],
        status: 'pending' as const,
        // Saved with the booking so the lab can see who is coming without reading profiles.
        patient_name: isHome ? collection.patient_name.trim() : userProfile?.full_name || null,
        patient_phone: isHome ? collection.patient_phone.trim() : userProfile?.phone || null,
        collection_type: isHome ? "home" : "visit",
        ...(isHome ? {
          home_collection_charge: homeCharge,
          patient_age: Number(collection.patient_age),
          patient_gender: collection.patient_gender,
          patient_address: collection.patient_address.trim(),
          patient_lat: collection.patient_lat,
          patient_lng: collection.patient_lng,
          collection_date: collection.collection_date,
          collection_time: collection.collection_time,
          collection_slot_minutes: lab.home_collection_slot_minutes ?? 60,
        } : {}),
        notes: walletDiscount > 0 ? `Wallet discount: PKR ${walletDiscount} (${walletCreditsUsed} credits used)` : null
      };

      console.log("Order data to insert:", orderData);

      const { data, error } = await createLabOrder(orderData);

      if (error) {
        console.error("Error saving order:", error);
        if (error.message === SLOT_TAKEN) {
          // Someone booked that collection time first; show it as taken and let the patient pick another.
          setCollection((current) => ({ ...current, collection_time: "" }));
          await queryClient.invalidateQueries({ queryKey: ["lab-collection-taken", lab.id] });
        }
        toast.error(error.message);
        return;
      }

      console.log("Order saved successfully:", data);

      // Combine tests + packages for notifications
      const allItemNames = [
        ...selectedTestItems.map(t => t.name),
        ...selectedPackages.map(p => `[Package] ${p.name}`)
      ];
      
      const allPdfItems = [
        ...selectedTestItems.map((test) => ({
          name: test.name,
          originalPrice: test.originalPrice,
          discountedPrice: test.discountedPrice,
          isPackage: false,
        })),
        ...selectedPackages.map((pkg) => ({
          name: `[Package] ${pkg.name}`,
          originalPrice: pkg.original_price || pkg.discounted_price,
          discountedPrice: pkg.discounted_price,
          isPackage: true,
          packageDiscountPercent: pkg.discount_percentage || 0,
        }))
      ];

      // Send email notification to admin and customer with PDF data
      sendAdminEmailNotification({
        type: 'order',
        patientName: userProfile?.full_name || 'Patient',
        patientPhone: userProfile?.phone,
        patientEmail: authUser.email || undefined,
        patientAge: userProfile?.age,
        patientGender: userProfile?.gender,
        patientCity: userProfile?.city,
        orderId: newId,
        labName: lab.name,
        testNames: allItemNames,
        totalAmount: payTotal,
        // PDF generation data
        tests: allPdfItems,
        totalOriginal,
        totalDiscounted,
        totalSavings,
        discountPercentage: discount,
        validityDays: 7,
        bookingDate: new Date().toLocaleDateString('en-PK', { 
          year: 'numeric', 
          month: '2-digit', 
          day: '2-digit' 
        }),
      }).catch(console.error);

      // Deduct wallet credits if used
      if (walletCreditsUsed > 0) {
        await deductCredits.mutateAsync({
          credits: walletCreditsUsed,
          serviceType: "lab_discount",
          referenceId: newId,
          description: `Discount on lab test booking at ${lab.name}`,
        });
      }

      // Award credits for booking
      if (walletEnabled) {
        await addCredits.mutateAsync({
          credits: creditsPerBooking,
          serviceType: "lab_test",
          referenceId: newId,
          description: `Lab test booking at ${lab.name}`,
        });
        toast.success(`🎉 You earned ${creditsPerBooking} wallet credits!`);
      }

      setBookingConfirmed(true);
      toast.success("Booking request sent. Waiting for the lab's approval.");
    } catch (error: any) {
      console.error("Error saving order:", error);
      console.error("Error stack:", error?.stack);
      toast.error(`Failed to save order: ${error?.message || 'Unknown error'}`);
    } finally {
      setIsBooking(false);
    }
  };

  const handleCopyId = () => {
    navigator.clipboard.writeText(uniqueId);
    toast.success("ID copied to clipboard!");
  };

  const handlePrescriptionUpload = async (file: File) => {
    if (!user) {
      toast.error("Please sign in to upload prescriptions");
      navigate("/auth");
      return;
    }
    setPrescriptionFile(file);
  };

  const handleSubmitPrescription = async () => {
    if (!prescriptionFile || !user) return;

    setIsSavingPrescription(true);

    try {
      const uploadResult = await uploadPrescription(prescriptionFile);
      
      if (!uploadResult) {
        setIsSavingPrescription(false);
        return;
      }

      // Fetch user profile for notification
      const { data: profileData } = await fdb
        .from("profiles")
        .select("full_name, phone, city, age, gender")
        .eq("user_id", user.id)
        .single();

      const { error } = await fdb
        .from("prescriptions")
        .insert({
          user_id: user.id,
          lab_id: id || null,
          image_url: uploadResult.path,
          status: "pending_review" as any,
        });

      if (error) {
        console.error("Error saving prescription:", error);
        toast.error("Failed to save prescription");
        return;
      }

      // Send pending notification to admin and patient
      try {
        await invokeFunction("send-admin-notification", {
          body: {
            type: "prescription",
            status: "pending",
            patientName: profileData?.full_name || user.email?.split("@")[0] || "Patient",
            patientPhone: profileData?.phone || "",
            patientEmail: user.email,
            patientAge: profileData?.age,
            patientGender: profileData?.gender,
            patientCity: profileData?.city,
            labName: lab?.name || "Selected Lab",
            adminEmail: "mhmmdaqib@gmail.com",
          },
        });
      } catch (notifError) {
        console.error("Error sending notification:", notifError);
      }

      setPrescriptionSaved(true);
      toast.success("Prescription submitted for review!");
    } catch (error) {
      console.error("Error submitting prescription:", error);
      toast.error("Failed to submit prescription");
    } finally {
      setIsSavingPrescription(false);
    }
  };

  if (bookingConfirmed) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="container mx-auto px-4 pt-24 pb-12">
          <Card variant="elevated" className="max-w-2xl mx-auto text-center p-8">
            <div className="w-20 h-20 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-6">
              <Hourglass className="w-10 h-10 text-amber-600" />
            </div>
            <h1 className="text-2xl font-bold mb-2">Waiting for the lab's approval</h1>
            <p className="text-muted-foreground mb-4">
              Your booking request was sent to {lab.name}. It is not confirmed yet. As soon as the lab approves it,
              you will get an email and it will show as confirmed in My Bookings.
            </p>
            <Badge variant="warning" className="mb-6">Waiting for lab approval</Badge>

            <Card className="bg-primary/5 border-primary/20 mb-6">
              <CardContent className="p-6">
                <p className="text-sm text-muted-foreground mb-2">Your Booking ID</p>
                <div className="flex items-center justify-center gap-2">
                  <span className="text-2xl md:text-3xl font-mono font-bold text-primary tracking-wider">
                    {uniqueId}
                  </span>
                  <Button variant="ghost" size="icon" onClick={handleCopyId}>
                    <Copy className="w-5 h-5" />
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground mt-2">
                  {isHome ? "Keep this ID for the lab's team" : "Valid for 7 days once the lab approves it"}
                </p>
              </CardContent>
            </Card>

            <div className="space-y-3 text-left mb-6">
              <div className="flex justify-between py-2 border-b border-border">
                <span className="text-muted-foreground">Lab</span>
                <span className="font-medium">{lab.name}</span>
              </div>
              {selectedTests.length > 0 && (
                <div className="flex justify-between py-2 border-b border-border">
                  <span className="text-muted-foreground">Tests</span>
                  <span className="font-medium">{selectedTests.length} test(s)</span>
                </div>
              )}
              {selectedPackages.length > 0 && (
                <div className="flex justify-between py-2 border-b border-border">
                  <span className="text-muted-foreground">Health Packages</span>
                  <span className="font-medium">{selectedPackages.length} package(s)</span>
                </div>
              )}
              {testsOriginal > 0 && (
                <>
                  <div className="flex justify-between py-2 border-b border-border">
                    <span className="text-muted-foreground">Tests Subtotal</span>
                    <span className="text-muted-foreground line-through">
                      Rs. {testsOriginal.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-border">
                    <span className="text-muted-foreground">Lab Discount ({discount}%)</span>
                    <span className="text-medical-green font-medium">
                      - Rs. {(testsOriginal - testsDiscounted).toLocaleString()}
                    </span>
                  </div>
                </>
              )}
              {packagesOriginal > 0 && (
                <>
                  <div className="flex justify-between py-2 border-b border-border">
                    <span className="text-muted-foreground">Packages Subtotal</span>
                    {packagesSavings > 0 ? (
                      <span className="text-muted-foreground line-through">
                        Rs. {packagesOriginal.toLocaleString()}
                      </span>
                    ) : (
                      <span className="font-medium">
                        Rs. {packagesTotal.toLocaleString()}
                      </span>
                    )}
                  </div>
                  {packagesSavings > 0 && (
                    <div className="flex justify-between py-2 border-b border-border">
                      <span className="text-muted-foreground">Package Discount</span>
                      <span className="text-medical-green font-medium">
                        - Rs. {packagesSavings.toLocaleString()}
                      </span>
                    </div>
                  )}
                </>
              )}
              <div className="flex justify-between py-2 border-b border-border">
                <span className="text-muted-foreground">Sample collection</span>
                <span className="font-medium">{isHome ? "Home sample collection" : "Visit the lab"}</span>
              </div>
              {isHome && (
                <>
                  <div className="flex justify-between gap-4 py-2 border-b border-border">
                    <span className="text-muted-foreground">Date and time</span>
                    <span className="font-medium text-right">
                      {dayLabel(collection.collection_date)}, {slotLabel(collection.collection_time, lab.home_collection_slot_minutes)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4 py-2 border-b border-border">
                    <span className="text-muted-foreground">Patient</span>
                    <span className="font-medium text-right">{collection.patient_name}, {collection.patient_age} years</span>
                  </div>
                  <div className="flex justify-between gap-4 py-2 border-b border-border">
                    <span className="text-muted-foreground">Address</span>
                    <span className="font-medium text-right">{collection.patient_address}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-border">
                    <span className="text-muted-foreground">Home collection charge</span>
                    <span className="font-medium">{homeCharge > 0 ? `Rs. ${homeCharge.toLocaleString()}` : "Free"}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between py-2">
                <span className="font-semibold">Amount to pay</span>
                <span className="text-xl font-bold text-primary">
                  Rs. {payTotal.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <Button className="flex-1" onClick={() => navigate("/my-bookings")}>
                <FileText className="w-4 h-4" />
                View My Bookings
              </Button>
              <Button variant="outline" className="flex-1" onClick={() => navigate("/labs")}>
                Browse More Labs
              </Button>
            </div>
          </Card>
        </div>
        <Footer />
      </div>
    );
  }

  if (prescriptionSaved) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="container mx-auto px-4 pt-24 pb-12">
          <Card variant="elevated" className="max-w-2xl mx-auto text-center p-8">
            <div className="w-20 h-20 gradient-hero rounded-full flex items-center justify-center mx-auto mb-6 shadow-glow">
              <FileText className="w-10 h-10 text-primary-foreground" />
            </div>
            <h1 className="text-2xl font-bold mb-2">Prescription Submitted!</h1>
            <p className="text-muted-foreground mb-6">
              Your prescription has been sent to our admin team for review. You will be notified once the tests are approved.
            </p>

            <Card className="bg-primary/5 border-primary/20 mb-6">
              <CardContent className="p-6">
                <div className="flex items-center justify-center gap-2 mb-2">
                  <Badge variant="warning">Pending Review</Badge>
                </div>
                <p className="text-sm text-muted-foreground">
                  Our team will review your prescription and approve the appropriate tests. 
                  You can check the status in your <span className="font-medium">My Prescriptions</span> page.
                </p>
              </CardContent>
            </Card>

            <div className="flex flex-col sm:flex-row gap-3">
              <Button className="flex-1" onClick={() => navigate("/my-prescriptions")}>
                <FileText className="w-4 h-4 mr-2" />
                View My Prescriptions
              </Button>
              <Button variant="outline" className="flex-1" onClick={() => navigate("/labs")}>
                Browse More Labs
              </Button>
            </div>
          </Card>
        </div>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      {isBooking && (
        <div className="fixed inset-0 z-[100] bg-background/80 backdrop-blur-sm flex items-center justify-center" role="status" aria-live="polite">
          <div className="bg-card border border-border rounded-xl shadow-lg p-6 text-center max-w-xs mx-4">
            <Loader2 className="w-10 h-10 animate-spin text-primary mx-auto mb-3" />
            <p className="font-semibold text-foreground">Sending your booking to the lab...</p>
            <p className="text-sm text-muted-foreground mt-1">Please wait, do not close this page.</p>
          </div>
        </div>
      )}

      {/* Hero Banner */}
      <section className="pt-20 relative">
        {/* Cover Image */}
        <div className="relative h-48 sm:h-64 md:h-80 lg:h-96 w-full overflow-hidden">
          {lab.cover_image_url ? (
            <img 
              src={lab.cover_image_url} 
              alt={`${lab.name} cover`} 
              className="w-full h-full object-cover"
              onError={(e) => {
                // Hide broken image and show fallback
                e.currentTarget.style.display = 'none';
                e.currentTarget.parentElement?.classList.add('gradient-hero');
              }}
            />
          ) : (
            <div className="w-full h-full gradient-hero" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-background via-background/60 to-transparent" />
        </div>

        {/* Lab Info Overlay */}
        <div className="container mx-auto px-4 relative -mt-32 md:-mt-40">
          <Button
            variant="ghost"
            className="text-primary-foreground/90 hover:text-primary-foreground hover:bg-primary-foreground/10 mb-4"
            onClick={() => navigate("/labs")}
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Labs
          </Button>

          <Card className="p-6 md:p-8 shadow-lg">
            <div className="flex flex-col md:flex-row gap-6">
              {/* Logo */}
              <div className="shrink-0">
                {lab.logo_url ? (
                  <img 
                    src={lab.logo_url} 
                    alt={lab.name} 
                    className="w-16 h-16 sm:w-20 sm:h-20 md:w-24 md:h-24 rounded-xl object-contain bg-muted p-2 sm:p-3 border border-border" 
                    onError={(e) => {
                      // Replace with fallback on error
                      e.currentTarget.style.display = 'none';
                      const fallback = document.createElement('div');
                      fallback.className = 'w-16 h-16 sm:w-20 sm:h-20 md:w-24 md:h-24 rounded-xl gradient-hero flex items-center justify-center';
                      fallback.innerHTML = `<span class="text-xl sm:text-2xl md:text-3xl font-bold text-primary-foreground">${lab.name.charAt(0)}</span>`;
                      e.currentTarget.parentElement?.appendChild(fallback);
                    }}
                  />
                ) : (
                  <div className="w-16 h-16 sm:w-20 sm:h-20 md:w-24 md:h-24 rounded-xl gradient-hero flex items-center justify-center">
                    <span className="text-xl sm:text-2xl md:text-3xl font-bold text-primary-foreground">
                      {lab.name.charAt(0)}
                    </span>
                  </div>
                )}
              </div>

              {/* Lab Details */}
              <div className="flex-1 space-y-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <Badge className="bg-primary/10 text-primary border-primary/20">
                      <Sparkles className="w-3 h-3 mr-1" />
                      {discount}% Discount
                    </Badge>
                    {lab.rating && (
                      <Badge variant="outline" className="gap-1">
                        <Star className="w-3 h-3 fill-yellow-500 text-yellow-500" />
                        {lab.rating}
                        {lab.review_count && (
                          <span className="text-muted-foreground ml-1">({lab.review_count.toLocaleString()})</span>
                        )}
                      </Badge>
                    )}
                  </div>
                  <h1 className="text-2xl md:text-3xl lg:text-4xl font-bold text-foreground">
                    {lab.name}
                  </h1>
                </div>

                {/* Description */}
                {lab.description && (
                  <p className="text-foreground/70 leading-relaxed">
                    {lab.description}
                  </p>
                )}

                {/* Discount Info */}
                {discount > 0 && (
                  <div className="flex items-center gap-2 text-sm text-primary font-medium pt-2">
                    <Shield className="w-4 h-4" />
                    <span>Discount available across Pakistan</span>
                  </div>
                )}
              </div>
            </div>
          </Card>
        </div>
      </section>

      {/* Content */}
      <section className="py-8">
        <div className="container mx-auto px-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
            {/* Main Content */}
            <div className="lg:col-span-2 order-2 lg:order-1">
              <Card>
                <CardContent className="p-4 sm:p-6">
                  <Tabs defaultValue="manual">
                    <TabsList className="grid w-full grid-cols-2 mb-4">
                      <TabsTrigger value="manual" className="text-xs sm:text-sm">
                        <ShoppingCart className="w-3 h-3 sm:w-4 sm:h-4 mr-1 sm:mr-2" />
                        Select Tests
                      </TabsTrigger>
                      <TabsTrigger value="prescription" className="text-xs sm:text-sm">
                        <FileText className="w-3 h-3 sm:w-4 sm:h-4 mr-1 sm:mr-2" />
                        Upload Prescription
                      </TabsTrigger>
                    </TabsList>

                    <TabsContent value="manual">
                      {tests.length > 0 ? (
                        <TestSelector
                          tests={tests as any}
                          selectedTests={selectedTests}
                          onSelectionChange={setSelectedTests}
                        />
                      ) : (
                        <div className="text-center py-8 text-muted-foreground">
                          <p>No tests available for this lab yet.</p>
                          <p className="text-sm mt-2">Please check back later or contact the lab directly.</p>
                        </div>
                      )}
                    </TabsContent>

                    <TabsContent value="prescription">
                      <PrescriptionUploader
                        onUpload={handlePrescriptionUpload}
                        uploadedFile={prescriptionFile}
                        onRemove={() => setPrescriptionFile(null)}
                      />
                      {prescriptionFile && (
                        <div className="mt-4 space-y-3">
                          <p className="text-sm text-muted-foreground text-center">
                            Click below to submit your prescription for admin review. Our team will approve the tests and notify you.
                          </p>
                          <Button 
                            className="w-full" 
                            onClick={handleSubmitPrescription}
                            disabled={isUploading || isSavingPrescription}
                          >
                            {(isUploading || isSavingPrescription) ? (
                              <>
                                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                Submitting...
                              </>
                            ) : (
                              <>
                                <FileText className="w-4 h-4 mr-2" />
                                Submit Prescription for Review
                              </>
                            )}
                          </Button>
                        </div>
                      )}
                    </TabsContent>
                  </Tabs>
                </CardContent>
              </Card>

              {/* Health Packages Section */}
              {lab && (
                <HealthPackagesSection
                  labId={lab.id}
                  labName={lab.name}
                  selectedPackageIds={selectedPackages.map(p => p.id)}
                  onSelectionChange={setSelectedPackages}
                />
              )}
            </div>

            {/* Sidebar - Order Summary sticky on desktop */}
            <div className="order-1 lg:order-2">
              <div className="lg:sticky lg:top-20 z-10 space-y-4">
                {/* Order Summary */}
                <Card className="border-primary/20 shadow-md bg-background">
                  <CardContent className="p-4">
                    <h3 className="font-semibold text-base mb-3">Order Summary</h3>
                    {hasSelection ? (
                      <div className="space-y-3">
                        {/* Selected items - Scrollable list */}
                        <ScrollArea className="max-h-40 sm:max-h-48">
                          <div className="space-y-1.5 pr-2">
                            {/* Individual Tests */}
                            {selectedTestItems.map((test) => (
                              <div key={test.id} className="flex justify-between text-xs sm:text-sm">
                                <span className="truncate flex-1 pr-2">{test.name}</span>
                                <span className="font-medium shrink-0">
                                  Rs. {test.discountedPrice.toLocaleString()}
                                </span>
                              </div>
                            ))}
                            {/* Health Packages */}
                            {selectedPackages.map((pkg) => (
                              <div key={pkg.id} className="flex justify-between text-xs sm:text-sm bg-primary/5 rounded p-1.5 -mx-1.5">
                                <span className="truncate flex-1 pr-2 flex items-center gap-1">
                                  <Package className="w-3 h-3 text-primary shrink-0" />
                                  {pkg.name}
                                </span>
                                <span className="font-medium shrink-0 text-primary">
                                  Rs. {pkg.discounted_price.toLocaleString()}
                                </span>
                              </div>
                            ))}
                          </div>
                        </ScrollArea>

                        <div className="border-t border-border pt-3 space-y-1.5">
                          {selectedTests.length > 0 && (
                            <>
                              <div className="flex justify-between text-xs sm:text-sm">
                                <span className="text-muted-foreground">Tests Subtotal</span>
                                <span className="line-through text-muted-foreground">
                                  Rs. {testsOriginal.toLocaleString()}
                                </span>
                              </div>
                              <div className="flex justify-between text-xs sm:text-sm">
                                <span className="text-muted-foreground">
                                  Lab Discount ({discount}%)
                                </span>
                                <span className="text-medical-green">
                                  - Rs. {(testsOriginal - testsDiscounted).toLocaleString()}
                                </span>
                              </div>
                            </>
                          )}
                          {selectedPackages.length > 0 && (
                            <>
                              <div className="flex justify-between text-xs sm:text-sm">
                                <span className="text-muted-foreground">
                                  Packages ({selectedPackages.length})
                                </span>
                                {packagesSavings > 0 ? (
                                  <span className="line-through text-muted-foreground">
                                    Rs. {packagesOriginal.toLocaleString()}
                                  </span>
                                ) : (
                                  <span className="font-medium">
                                    Rs. {packagesTotal.toLocaleString()}
                                  </span>
                                )}
                              </div>
                              {packagesSavings > 0 && (
                                <div className="flex justify-between text-xs sm:text-sm">
                                  <span className="text-muted-foreground">Package Discount</span>
                                  <span className="text-medical-green">
                                    - Rs. {packagesSavings.toLocaleString()}
                                  </span>
                                </div>
                              )}
                            </>
                          )}
                          {walletDiscount > 0 && (
                            <div className="flex justify-between text-xs sm:text-sm">
                              <span className="text-muted-foreground flex items-center gap-1">
                                <Wallet className="w-3 h-3" /> Wallet Discount
                              </span>
                              <span className="text-green-600">
                                - Rs. {walletDiscount.toLocaleString()}
                              </span>
                            </div>
                          )}
                          {isHome && (
                            <div className="flex justify-between text-xs sm:text-sm">
                              <span className="text-muted-foreground flex items-center gap-1">
                                <Home className="w-3 h-3" /> Home collection charge
                              </span>
                              <span>{homeCharge > 0 ? `+ Rs. ${homeCharge.toLocaleString()}` : "Free"}</span>
                            </div>
                          )}
                          <div className="flex justify-between font-semibold text-base sm:text-lg pt-2 border-t border-border">
                            <span>Total</span>
                            <span className="text-primary">
                              Rs. {payTotal.toLocaleString()}
                            </span>
                          </div>
                        </div>

                        {totalSavings > 0 && (
                          <Badge variant="success" className="w-full justify-center py-1.5 text-xs">
                            You save Rs. {(totalSavings + walletDiscount).toLocaleString()}!
                          </Badge>
                        )}

                        {/* Wallet Redemption */}
                        {user && (
                          <WalletRedemption
                            maxDiscount={totalDiscounted}
                            appliedDiscount={walletDiscount}
                            onApplyDiscount={(discount, credits) => {
                              setWalletDiscount(discount);
                              setWalletCreditsUsed(credits);
                            }}
                            onRemoveDiscount={() => {
                              setWalletDiscount(0);
                              setWalletCreditsUsed(0);
                            }}
                          />
                        )}

                        <CollectionChoice
                          lab={lab}
                          discount={discount}
                          mode={collectionMode}
                          onModeChange={setCollectionMode}
                          details={collection}
                          onDetailsChange={setCollection}
                        />

                        <Button
                          className="w-full"
                          size="default"
                          onClick={handleConfirmBooking}
                          disabled={isBooking}
                        >
                          {isBooking ? (
                            <>
                              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                              Sending your booking...
                            </>
                          ) : (
                            "Send Booking Request"
                          )}
                        </Button>
                        <p className="text-[11px] text-center text-muted-foreground">
                          The lab approves every booking. You will see it as confirmed in My Bookings.
                        </p>
                      </div>
                    ) : (
                      <div className="text-center py-4">
                        <ShoppingCart className="w-10 h-10 text-muted-foreground/30 mx-auto mb-2" />
                        <p className="text-xs sm:text-sm text-muted-foreground">
                          Select tests or packages to see pricing
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Quick Info - Hidden on mobile when items selected */}
                <Card className={cn(!hasSelection ? "block" : "hidden lg:block", "bg-background")}>
                  <CardContent className="p-4 space-y-2">
                    <h3 className="font-semibold text-base mb-2">Quick Info</h3>
                    {(lab.opening_time || lab.closing_time) && (
                      <div className="flex items-center gap-2 text-xs sm:text-sm">
                        <Clock className="w-4 h-4 text-muted-foreground shrink-0" />
                        <span>Open {lab.opening_time || "7:00 AM"} - {lab.closing_time || "10:00 PM"}</span>
                      </div>
                    )}
                    {lab.contact_phone && (
                      <div className="flex items-center gap-2 text-xs sm:text-sm">
                        <Phone className="w-4 h-4 text-muted-foreground shrink-0" />
                        <a href={`tel:${lab.contact_phone}`} className="hover:text-primary transition-colors">
                          {lab.contact_phone}
                        </a>
                      </div>
                    )}
                    <div className="flex items-center gap-2 text-xs sm:text-sm">
                      <Shield className="w-4 h-4 text-muted-foreground shrink-0" />
                      <span>ISO 15189 Certified</span>
                    </div>
                    {discount > 0 && (
                      <div className="flex items-start gap-2 text-xs sm:text-sm">
                        <MapPin className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                        <div>
                          <span className="font-medium text-primary">{discount}% Discount</span>
                          <div className="text-muted-foreground">
                            Available anywhere in Pakistan
                          </div>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>

          {/* Branches Section - Separate from sidebar to prevent overlap */}
          {lab.branches && lab.branches.length > 0 && (
            <div className="mt-8">
              <BranchesSection branches={lab.branches} labName={lab.name} />
            </div>
          )}
        </div>
      </section>

      <Footer />
    </div>
  );
};

export default LabDetail;
