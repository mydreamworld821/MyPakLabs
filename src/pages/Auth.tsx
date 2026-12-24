import { useState, useEffect, useMemo } from "react";
import { useSearchParams, Link, useNavigate, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ArrowLeft, Loader2 } from "lucide-react";
import { myPakLabsIcon } from "@/lib/brand";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { signInWithFirebaseGoogle } from "@/lib/firebase";

const REDIRECT_KEY = "mypaklabs:post-auth-redirect";

// Only same-site paths are remembered, never full URLs.
const safePath = (value: unknown): string | null =>
  typeof value === "string" && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/auth")
    ? value
    : null;

const Auth = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, authError } = useAuth();
  const isSignup = searchParams.get("mode") === "signup";
  const [isLoading, setIsLoading] = useState(false);

  // Where to go after sign-in: the page that sent the user here, or the one
  // remembered before leaving for Google.
  const redirectPath = useMemo(() => {
    const from = (location.state as any)?.from;
    const fromState =
      typeof from === "string"
        ? safePath(from)
        : from && typeof from.pathname === "string"
          ? safePath(`${from.pathname}${from.search ?? ""}${from.hash ?? ""}`)
          : null;
    return fromState ?? safePath(sessionStorage.getItem(REDIRECT_KEY)) ?? "/";
  }, [location.state]);

  useEffect(() => {
    if (user) {
      sessionStorage.removeItem(REDIRECT_KEY);
      navigate(redirectPath, { replace: true });
    }
  }, [user, navigate, redirectPath]);

  const handleGoogleSignIn = async () => {
    setIsLoading(true);
    sessionStorage.setItem(REDIRECT_KEY, redirectPath);

    try {
      await signInWithFirebaseGoogle();
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === "auth/popup-blocked") {
        toast.error("Allow pop-ups for this site, then try Google sign-in again.");
      } else if (code === "auth/unauthorized-domain") {
        toast.error("Google sign-in is not enabled for this website address yet.");
      } else if (code !== "auth/popup-closed-by-user" && code !== "auth/cancelled-popup-request") {
        toast.error("Google sign-in couldn't be completed. Please try again.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex">
      {/* Left Panel - Sign in */}
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <Link to="/" className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors mb-8">
            <ArrowLeft className="w-4 h-4" />
            Back to home
          </Link>

          <div className="flex items-center gap-3 mb-8">
            <img
              src={myPakLabsIcon}
              alt="MyPakLabs Logo"
              className="w-12 h-12 rounded-xl object-contain"
            />
            <div>
              <h1 className="text-2xl font-bold">MyPakLabs</h1>
              <p className="text-sm text-muted-foreground">Your health, our priority</p>
            </div>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>{isSignup ? "Create your account" : "Welcome to MyPakLabs"}</CardTitle>
              <CardDescription>
                Sign in securely with Google. New and existing users use the same button.
                If you already have an account, choose the same Google email address.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 px-5 pb-5">
              {authError && <p role="alert" className="text-sm text-destructive">{authError}</p>}
              <Button
                type="button"
                variant="outline"
                className="h-11 w-full border-[#747775] bg-white font-medium text-[#1f1f1f] hover:bg-[#f8f9fa] hover:text-[#1f1f1f]"
                onClick={handleGoogleSignIn}
                disabled={isLoading}
              >
                {isLoading ? (
                  <Loader2 className="mr-2.5 h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <svg aria-hidden="true" className="mr-2.5 h-[18px] w-[18px]" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
                    <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
                  </svg>
                )}
                {isLoading ? "Connecting..." : "Continue with Google"}
              </Button>

              <p className="text-xs text-muted-foreground">
                By continuing, you agree to our{" "}
                <Link to="/terms" className="text-primary hover:underline">
                  Terms &amp; Conditions
                </Link>{" "}
                and{" "}
                <Link to="/privacy" className="text-primary hover:underline">
                  Privacy Policy
                </Link>
                .
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Right Panel - Hero */}
      <div className="hidden lg:flex flex-1 gradient-hero items-center justify-center p-12 relative overflow-hidden">
        <div className="absolute inset-0 bg-[url('/grid.svg')] opacity-10" />
        <div className="relative text-center text-primary-foreground max-w-md">
          <h2 className="text-3xl font-bold mb-4">
            Save up to 35% on Lab Tests
          </h2>
          <p className="text-primary-foreground/80 mb-8">
            Join thousands of patients who are saving money on their diagnostic tests across Pakistan's top laboratories.
          </p>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div className="bg-primary-foreground/10 rounded-lg p-4">
              <div className="text-2xl font-bold">50+</div>
              <div className="text-primary-foreground/70">Partner Labs</div>
            </div>
            <div className="bg-primary-foreground/10 rounded-lg p-4">
              <div className="text-2xl font-bold">100K+</div>
              <div className="text-primary-foreground/70">Tests Booked</div>
            </div>
            <div className="bg-primary-foreground/10 rounded-lg p-4">
              <div className="text-2xl font-bold">35%</div>
              <div className="text-primary-foreground/70">Max Discount</div>
            </div>
            <div className="bg-primary-foreground/10 rounded-lg p-4">
              <div className="text-2xl font-bold">4.8★</div>
              <div className="text-primary-foreground/70">User Rating</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Auth;
