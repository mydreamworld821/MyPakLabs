import { render, screen, fireEvent, waitFor, cleanup, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { User } from "firebase/auth";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import Auth from "@/pages/Auth";
import { isGoogleUser, toAppUser, rolesFromClaims } from "@/lib/firebaseAuthUser";

const mocks = vi.hoisted(() => ({ listener: null as any, login: vi.fn(), logout: vi.fn(), oldLogout: vi.fn(), unsubscribe: vi.fn() }));
vi.mock("@/lib/firebase", () => ({ auth: {}, signInWithFirebaseGoogle: mocks.login, signOutFirebase: mocks.logout }));
vi.mock("firebase/auth", () => ({ onIdTokenChanged: (_auth: any, listener: any) => { mocks.listener = listener; return mocks.unsubscribe; } }));
vi.mock("@/lib/profileStore", () => ({ ensureProfile: async () => {} }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { signOut: mocks.oldLogout } } }));
const googleUser = {
  uid: "preserved-user-id", email: "patient@example.com", displayName: "Patient", photoURL: null, phoneNumber: null,
  providerData: [{ providerId: "google.com" }], getIdTokenResult: async () => ({ claims: {} }),
} as unknown as User;
function Status() {
  const { user, isAdmin, isLoading, signOut } = useAuth();
  return <><p>{isLoading ? "Loading" : user?.id ?? "Signed out"}</p><p>{isAdmin ? "Admin" : "Not admin"}</p><button onClick={signOut}>Sign out</button></>;
}
beforeEach(() => { vi.clearAllMocks(); mocks.oldLogout.mockResolvedValue({}); mocks.logout.mockResolvedValue(undefined); });
afterEach(cleanup);
it("preserves the existing account ID", () => { expect(toAppUser(googleUser).id).toBe("preserved-user-id"); });
it("accepts Google and rejects password-only accounts", () => {
  expect(isGoogleUser(googleUser)).toBe(true);
  expect(isGoogleUser({ ...googleUser, providerData: [{ providerId: "password" }] } as User)).toBe(false);
});
it("does not grant admin from an email or truthy string", () => {
  expect(rolesFromClaims({ email: "mhmmdaqib@gmail.com", admin: "true" }).isAdmin).toBe(false);
  expect(rolesFromClaims({ admin: true }).isAdmin).toBe(true);
});
it("only initiates Firebase Google sign-in from the login page", async () => {
  mocks.login.mockResolvedValue({ user: googleUser });
  render(<MemoryRouter><AuthProvider><Auth /></AuthProvider></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
  await waitFor(() => expect(mocks.login).toHaveBeenCalledTimes(1));
  expect(screen.queryByLabelText(/password/i)).not.toBeInTheDocument();
});
it("restores Firebase state and signs out through Firebase", async () => {
  render(<AuthProvider><Status /></AuthProvider>);
  await act(async () => { await mocks.listener(googleUser); });
  await screen.findByText("preserved-user-id");
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  await screen.findByText("Signed out");
  expect(mocks.logout).toHaveBeenCalledTimes(1);
  expect(mocks.oldLogout).toHaveBeenCalledWith({ scope: "local" });
});
it("does not restore a password-only Firebase session", async () => {
  render(<AuthProvider><Status /></AuthProvider>);
  await act(async () => { await mocks.listener({ ...googleUser, providerData: [{ providerId: "password" }] }); });
  await screen.findByText("Signed out");
  expect(mocks.logout).toHaveBeenCalledTimes(1);
});
it("ignores a stale token result after logout", async () => {
  let resolve: (value: any) => void;
  const token = new Promise((r) => { resolve = r; });
  render(<AuthProvider><Status /></AuthProvider>);
  await act(async () => {
    const pending = mocks.listener({ ...googleUser, getIdTokenResult: () => token });
    await mocks.listener(null);
    resolve!({ claims: { admin: true } });
    await pending;
  });
  await screen.findByText("Signed out");
  expect(screen.getByText("Not admin")).toBeInTheDocument();
});
it("keeps the page signed in while the login token renews", async () => {
  let resolve: (value: any) => void;
  const renewal = new Promise((r) => { resolve = r; });
  render(<AuthProvider><Status /></AuthProvider>);
  await act(async () => { await mocks.listener(googleUser); });
  await screen.findByText("preserved-user-id");
  let pending: Promise<void>;
  act(() => { pending = mocks.listener({ ...googleUser, getIdTokenResult: () => renewal }); });
  expect(screen.getByText("preserved-user-id")).toBeInTheDocument();
  expect(screen.queryByText("Loading")).not.toBeInTheDocument();
  await act(async () => { resolve!({ claims: { admin: true } }); await pending; });
  expect(screen.getByText("preserved-user-id")).toBeInTheDocument();
  expect(screen.getByText("Admin")).toBeInTheDocument();
});
