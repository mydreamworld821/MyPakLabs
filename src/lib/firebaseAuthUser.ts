import type { User } from "firebase/auth";

// Existing screens keep their field names, without a fabricated Cloud session.
export interface AppUser {
  id: string;
  email: string | null;
  phone: string | null;
  user_metadata: { full_name: string; name: string; avatar_url: string; picture: string };
}

export const toAppUser = (user: User): AppUser => ({
  id: user.uid,
  email: user.email,
  phone: user.phoneNumber,
  user_metadata: {
    full_name: user.displayName ?? "",
    name: user.displayName ?? "",
    avatar_url: user.photoURL ?? "",
    picture: user.photoURL ?? "",
  },
});

export const isGoogleUser = (user: User): boolean =>
  user.providerData.some((provider) => provider.providerId === "google.com");

// Only Firebase-signed claims grant roles; never compare an email address.
export const rolesFromClaims = (claims: Record<string, unknown>) => ({
  isAdmin: claims.admin === true,
  isModerator: claims.moderator === true,
});
