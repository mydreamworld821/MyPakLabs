import { syncAllNurseAccounts } from "@/lib/providerAccess";
import { invokeFunction } from "@/lib/invokeFunction";
import { useState, useEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { adminDb } from "@/lib/adminDb";
import { watchNewRows } from "@/lib/firestoreDb";
import { toast } from "sonner";
import { playNotificationSound } from "@/utils/notificationSound";
import { useLabApplications } from "@/hooks/useLabApplications";
import {
  FlaskConical,
  LayoutDashboard,
  Building2,
  TestTube,
  ShoppingCart,
  FileText,
  Users,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronRight,
  Bell,
  Stethoscope,
  UserRound,
  LayoutGrid,
  Star,
  Scissors,
  MessageSquare,
  MapPin,
  Heart,
  AlertTriangle,
  Calendar,
  ClipboardList,
  Store,
  Pill,
  Image,
  Palette,
  Zap,
  Wallet,
  Package,
  Mail,
  Megaphone,
  PlusCircle,
  LayoutTemplate,
  History,
  BarChart3,
  UserMinus,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface AdminLayoutProps {
  children: React.ReactNode;
}

const navItems = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/homepage-builder", label: "Visual Builder", icon: Palette },
  { href: "/admin/homepage-layout", label: "Homepage Layout", icon: LayoutGrid },
  { href: "/admin/page-layouts", label: "Page Layouts", icon: Settings },
  { href: "/admin/hero-settings", label: "Hero Banner", icon: Image },
  { href: "/admin/service-cards", label: "Service Cards", icon: LayoutGrid },
  { href: "/admin/quick-access-services", label: "Quick Access", icon: Zap },
  { href: "/admin/quick-access-layout", label: "Quick Access Layout", icon: Settings },
  { href: "/admin/labs", label: "Labs", icon: Building2 },
  { href: "/admin/lab-partners", label: "Lab Partners", icon: FlaskConical },
  { href: "/admin/featured-labs", label: "Featured Labs", icon: Star },
  { href: "/admin/health-packages", label: "Health Packages", icon: Package },
  { href: "/admin/tests", label: "Tests", icon: TestTube },
  { href: "/admin/lab-tests", label: "Lab Pricing", icon: FlaskConical },
  { href: "/admin/orders", label: "Orders", icon: ShoppingCart },
  { href: "/admin/prescriptions", label: "Prescriptions", icon: FileText },
  { href: "/admin/medical-stores", label: "Medical Stores", icon: Store },
  { href: "/admin/medicine-orders", label: "Medicine Orders", icon: Pill },
  { href: "/admin/specializations", label: "Specializations", icon: Stethoscope },
  { href: "/admin/doctors", label: "Doctors", icon: UserRound },
  { href: "/admin/doctor-appointments", label: "Dr. Appointments", icon: Calendar },
  { href: "/admin/featured-doctors", label: "Featured Doctors", icon: Star },
  { href: "/admin/nurses", label: "Nurses", icon: Heart },
  { href: "/admin/nurse-bookings", label: "Nurse Bookings", icon: ClipboardList },
  { href: "/admin/featured-nurses", label: "Featured Nurses", icon: Star },
  { href: "/admin/hospitals", label: "Hospitals", icon: Building2 },
  { href: "/admin/surgeries", label: "Surgeries", icon: Scissors },
  { href: "/admin/surgery-inquiries", label: "Surgery Leads", icon: MessageSquare },
  { href: "/admin/emergency-requests", label: "Emergency Requests", icon: AlertTriangle },
  { href: "/admin/health-posts", label: "Health Hub", icon: Heart },
  { href: "/admin/locations", label: "Locations", icon: MapPin },
  { href: "/admin/reviews", label: "Reviews", icon: MessageSquare },
  { href: "/admin/partners", label: "Partners", icon: Building2 },
  { href: "/admin/nurse-commissions", label: "Nurse Commissions", icon: Wallet },
  { href: "/admin/lab-reports", label: "Lab Reports", icon: FileText },
  { href: "/admin/legal-pages", label: "Legal Pages", icon: FileText },
  { href: "/admin/app-versions", label: "App Versions", icon: Zap },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/email-log", label: "Email Log", icon: Mail },
];

// Marketing & Notifications: every entry opens one section of the same page.
const marketingItems = [
  { tab: "campaigns", label: "Email Campaigns", icon: Megaphone },
  { tab: "create", label: "Create New Campaign", icon: PlusCircle },
  { tab: "templates", label: "Campaign Templates", icon: LayoutTemplate },
  { tab: "audience", label: "Audience Management", icon: Users },
  { tab: "history", label: "Campaign History", icon: History },
  { tab: "analytics", label: "Email Analytics", icon: BarChart3 },
  { tab: "unsubscribes", label: "Unsubscribe Management", icon: UserMinus },
  { tab: "settings", label: "Marketing Settings", icon: Settings },
];

const AdminLayout = ({ children }: AdminLayoutProps) => {
  const { user, signOut, isAdmin } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [newPrescriptionCount, setNewPrescriptionCount] = useState(0);
  const [newOrderCount, setNewOrderCount] = useState(0);
  const [pendingReviewsCount, setPendingReviewsCount] = useState(0);
  const [pendingPartnersCount, setPendingPartnersCount] = useState(0);
  const [pendingCommissionsCount, setPendingCommissionsCount] = useState(0);

  useEffect(() => {
    if (!isAdmin) {
      navigate("/");
    }
  }, [isAdmin, navigate]);

  const ADMIN_EMAIL = "support@mypaklabs.com";

  // Helper function to send email notification
  const sendEmailNotification = async (
    type: "prescription" | "order" | "commission_payment",
    patientName: string,
    labName?: string,
    orderId?: string,
    extraData?: { nurseName?: string; amount?: number }
  ) => {
    try {
      await invokeFunction('send-admin-notification', {
        body: {
          type,
          patientName,
          labName,
          orderId,
          adminEmail: ADMIN_EMAIL,
          ...extraData,
        },
      });
    } catch (error) {
      console.error('Failed to send email notification:', error);
    }
  };

  // Every approved, Live nurse can answer emergencies, without staff re-saving each one.
  useEffect(() => { void syncAllNurseAccounts(); }, []);

  // Real-time subscription for new prescriptions
  useEffect(() => {
    const stop = watchNewRows('prescriptions', async (row) => {
          const payload = { new: row };
          // Fetch patient info for the notification
          const { data: profile } = await adminDb
            .from('profiles')
            .select('full_name')
            .eq('user_id', payload.new.user_id)
            .maybeSingle();

          const patientName = profile?.full_name || 'A patient';
          
          // Play notification sound
          playNotificationSound();
          
          // Send email notification
          sendEmailNotification('prescription', patientName);
          
          toast.info(`New Prescription Uploaded`, {
            description: `${patientName} has uploaded a new prescription for review.`,
            action: {
              label: 'View',
              onClick: () => navigate('/admin/prescriptions'),
            },
            duration: 10000,
          });

          setNewPrescriptionCount((prev) => prev + 1);
    });

    return () => {
      stop();
    };
  }, [navigate]);

  // Real-time subscription for new orders
  useEffect(() => {
    const stop = watchNewRows('orders', async (row) => {
          const payload = { new: row };
          // Fetch patient info and lab name for the notification
          const [profileResult, labResult] = await Promise.all([
            adminDb
              .from('profiles')
              .select('full_name')
              .eq('user_id', payload.new.user_id)
              .maybeSingle(),
            adminDb
              .from('labs')
              .select('name')
              .eq('id', payload.new.lab_id)
              .maybeSingle()
          ]);

          const patientName = profileResult.data?.full_name || 'A patient';
          const labName = labResult.data?.name || 'a lab';
          
          // Play notification sound
          playNotificationSound();
          
          // Send email notification
          sendEmailNotification('order', patientName, labName, payload.new.unique_id);
          
          toast.success(`New Order Placed`, {
            description: `${patientName} booked tests at ${labName} (${payload.new.unique_id})`,
            action: {
              label: 'View',
              onClick: () => navigate('/admin/orders'),
            },
            duration: 10000,
          });

          setNewOrderCount((prev) => prev + 1);
    });

    return () => {
      stop();
    };
  }, [navigate]);

  // Fetch pending reviews, partners, and commissions count on mount
  useEffect(() => {
    const fetchPendingCounts = async () => {
      const [reviewsResult, partnersResult, commissionsResult] = await Promise.all([
        adminDb
          .from('reviews')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'pending'),
        adminDb
          .from('partners')
          .select('*', { count: 'exact', head: true })
          .eq('is_approved', false),
        adminDb
          .from('nurse_commission_payments')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'pending')
      ]);
      
      setPendingReviewsCount(reviewsResult.count || 0);
      setPendingPartnersCount(partnersResult.count || 0);
      setPendingCommissionsCount(commissionsResult.count || 0);
    };

    fetchPendingCounts();
    // These lists live in Lovable Cloud, which no longer pushes live changes to the panel.
    const timer = setInterval(fetchPendingCounts, 60000);
    return () => clearInterval(timer);
  }, []);

  // New nurse commission payments, checked every minute
  useEffect(() => {
    const seen = new Set<string>();
    let first = true;
    const check = async () => {
      const { data } = await adminDb
        .from('nurse_commission_payments')
        .select('id, amount, nurse_id, nurses(full_name)')
        .eq('status', 'pending');
      for (const payment of data || []) {
        if (seen.has(payment.id)) continue;
        seen.add(payment.id);
        if (first) continue;
        const nurseName = payment.nurses?.full_name || 'A nurse';
        const amount = payment.amount || 0;
        playNotificationSound();
        sendEmailNotification('commission_payment', nurseName, undefined, undefined, { nurseName, amount });
        toast.info(`New Commission Payment Submitted`, {
          description: `${nurseName} submitted a payment of Rs. ${amount.toLocaleString()} for review.`,
          action: {
            label: 'Review',
            onClick: () => navigate('/admin/nurse-commissions'),
          },
          duration: 10000,
        });
      }
      first = false;
    };
    check();
    const timer = setInterval(check, 60000);
    return () => clearInterval(timer);
  }, [navigate]);

  // New lab partner requests: counted on the menu, announced once each
  const { pending: pendingLabRequests, isSuccess: labRequestsLoaded } = useLabApplications();
  const seenLabRequests = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!labRequestsLoaded) return;
    const first = seenLabRequests.current === null;
    const seen = seenLabRequests.current ?? new Set<string>();
    seenLabRequests.current = seen;
    for (const request of pendingLabRequests) {
      if (seen.has(request.id)) continue;
      seen.add(request.id);
      if (first) continue;
      playNotificationSound();
      toast.info("New Lab Partner Request", {
        description: `${request.applicant_name} asked to run ${request.labs?.name ?? request.lab_name}.`,
        action: { label: "Review", onClick: () => navigate("/admin/lab-partners") },
        duration: 10000,
      });
    }
  }, [pendingLabRequests, labRequestsLoaded, navigate]);

  // Reset notification counts when visiting respective pages
  useEffect(() => {
    if (location.pathname === '/admin/prescriptions') {
      setNewPrescriptionCount(0);
    }
    if (location.pathname === '/admin/orders') {
      setNewOrderCount(0);
    }
  }, [location.pathname]);

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  return (
    <div className="min-h-screen bg-muted/30">
      {/* Mobile Header */}
      <header className="lg:hidden fixed top-0 left-0 right-0 h-16 bg-background border-b z-50 flex items-center px-4">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setIsSidebarOpen(!isSidebarOpen)}
        >
          {isSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </Button>
        <div className="flex items-center gap-2 ml-3">
          <div className="w-8 h-8 gradient-hero rounded-lg flex items-center justify-center">
            <FlaskConical className="w-4 h-4 text-primary-foreground" />
          </div>
          <span className="font-semibold">MyPakLabs Admin</span>
        </div>
      </header>

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed top-0 left-0 h-full w-64 bg-background border-r z-40 transition-transform lg:translate-x-0",
          isSidebarOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex flex-col h-full">
          {/* Logo */}
          <div className="h-16 flex items-center gap-3 px-4 border-b">
            <div className="w-10 h-10 gradient-hero rounded-lg flex items-center justify-center shadow-glow">
              <FlaskConical className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="font-bold">MyPakLabs</h1>
              <p className="text-xs text-muted-foreground">Admin Panel</p>
            </div>
          </div>

          {/* Navigation */}
          <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
            {navItems.map((item) => {
              const isActive = location.pathname === item.href;
              const isPrescriptions = item.href === '/admin/prescriptions';
              const isOrders = item.href === '/admin/orders';
              const isReviews = item.href === '/admin/reviews';
              const isPartners = item.href === '/admin/partners';
              const isCommissions = item.href === '/admin/nurse-commissions';
              const isLabPartners = item.href === '/admin/lab-partners';
              
              let badgeCount = 0;
              if (isPrescriptions) badgeCount = newPrescriptionCount;
              else if (isOrders) badgeCount = newOrderCount;
              else if (isReviews) badgeCount = pendingReviewsCount;
              else if (isPartners) badgeCount = pendingPartnersCount;
              else if (isCommissions) badgeCount = pendingCommissionsCount;
              else if (isLabPartners) badgeCount = pendingLabRequests.length;
              
              const showBadge = badgeCount > 0;
              
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  onClick={() => setIsSidebarOpen(false)}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors relative",
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted"
                  )}
                >
                  <item.icon className="w-5 h-5" />
                  {item.label}
                  {showBadge && (
                    <span className={cn(
                      "ml-auto flex items-center justify-center min-w-5 h-5 px-1.5 text-xs font-bold rounded-full animate-pulse",
                      isOrders ? "bg-green-500 text-white" : "bg-destructive text-destructive-foreground"
                    )}>
                      {badgeCount}
                    </span>
                  )}
                  {isActive && !showBadge && <ChevronRight className="w-4 h-4 ml-auto" />}
                </Link>
              );
            })}
            <p className="px-3 pt-4 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Marketing &amp; Notifications</p>
            {marketingItems.map((item) => {
              const current = new URLSearchParams(location.search).get("tab") ?? "campaigns";
              const isActive = location.pathname === "/admin/marketing" && current === item.tab;
              return (
                <Link
                  key={item.tab}
                  to={`/admin/marketing?tab=${item.tab}`}
                  onClick={() => setIsSidebarOpen(false)}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors",
                    isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-muted"
                  )}
                >
                  <item.icon className="w-5 h-5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* User Section */}
          <div className="p-4 border-t">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                <Users className="w-5 h-5 text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">Admin</p>
                <p className="text-xs text-muted-foreground truncate">
                  {user?.email}
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              className="w-full justify-start gap-2"
              onClick={handleSignOut}
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </Button>
          </div>
        </div>
      </aside>

      {/* Overlay */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-background/80 backdrop-blur-sm z-30 lg:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Main Content */}
      <main className="lg:ml-64 pt-16 lg:pt-0 min-h-screen">
        {children}
      </main>
    </div>
  );
};

export default AdminLayout;
