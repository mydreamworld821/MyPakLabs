import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { onIdTokenChanged } from "firebase/auth";
import { auth, signOutFirebase } from "@/lib/firebase";
import { AppUser, isGoogleUser, rolesFromClaims, toAppUser } from "@/lib/firebaseAuthUser";
import { supabase } from "@/integrations/supabase/client";
import { ensureProfile } from "@/lib/profileStore";
import { announceRegistration, rememberContact } from "@/lib/registrationEmail";

interface AuthContextType {
  user: AppUser | null;
  isLoading: boolean;
  isAdmin: boolean;
  isModerator: boolean;
  authError: string | null;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<AppUser | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isModerator, setIsModerator] = useState(false);

  useEffect(() => {
    let generation = 0;
    // The account currently shown; a background token renewal for it must not reset the page.
    let activeUid: string | null = null;
    // Clear the former local session; never authenticate through Lovable Cloud.
    void supabase.auth.signOut({ scope: "local" }).catch(() => {});
    const unsubscribe = onIdTokenChanged(auth, async (firebaseUser) => {
      const current = ++generation;
      const sameUser = !!firebaseUser && firebaseUser.uid === activeUid;
      if (!sameUser) {
        activeUid = null;
        setUser(null);
        setIsAdmin(false);
        setIsModerator(false);
        setIsLoading(true);
      }
      try {
        if (!firebaseUser) return;
        if (!isGoogleUser(firebaseUser)) {
          setAuthError("Please sign in using Continue with Google.");
          await signOutFirebase();
          return;
        }
        const token = await firebaseUser.getIdTokenResult();
        if (current !== generation) return;
        const roles = rolesFromClaims(token.claims);
        setIsAdmin(roles.isAdmin);
        setIsModerator(roles.isModerator);
        setAuthError(null);
        if (sameUser) return; // renewal: roles refreshed, the signed-in person stays as is
        activeUid = firebaseUser.uid;
        setUser(toAppUser(firebaseUser));
        // New Google users get their profile here; it never blocks sign-in.
        void ensureProfile(toAppUser(firebaseUser)).catch(() => {});
        // A brand-new account is announced once (welcome email and admin notice); never blocks sign-in.
        void announceRegistration(firebaseUser);
        void rememberContact(firebaseUser.uid);
      } catch {
        if (current === generation && !sameUser) setAuthError("Your sign-in could not be verified. Please try again.");
      } finally {
        if (current === generation) setIsLoading(false);
      }
    }, () => {
      ++generation;
      activeUid = null;
      setUser(null);
      setIsAdmin(false);
      setIsModerator(false);
      setIsLoading(false);
      setAuthError("Google sign-in is unavailable. Please try again.");
    });
    return () => { ++generation; unsubscribe(); };
  }, []);

  const signOut = async () => {
    await signOutFirebase();
    setUser(null);
    setIsAdmin(false);
    setIsModerator(false);
    setAuthError(null);
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, isAdmin, isModerator, authError, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) throw new Error("useAuth must be used within an AuthProvider");
  return context;
};
