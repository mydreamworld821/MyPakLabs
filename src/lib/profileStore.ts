import { fdb } from "@/lib/firestoreDb";
import type { AppUser } from "@/lib/firebaseAuthUser";

/**
 * Makes sure a signed-in Google user has a profile, and fills a missing
 * name or picture from their Google account. The phone number is never
 * provided by Google, so the person adds it on their profile page.
 */
export const ensureProfile = async (user: AppUser) => {
  const { data, error } = await fdb.from("profiles").select().eq("user_id", user.id).limit(1);
  if (error) return;
  const profile = data?.[0];
  const name = user.user_metadata.full_name || null;
  const avatar = user.user_metadata.avatar_url || null;
  if (!profile) {
    await fdb.from("profiles").insert({
      id: user.id, user_id: user.id, full_name: name, avatar_url: avatar,
      phone: null, city: null, age: null, gender: null, medical_history: null,
    });
    return;
  }
  const patch: Record<string, string> = {};
  if (!profile.full_name && name) patch.full_name = name;
  if (!profile.avatar_url && avatar) patch.avatar_url = avatar;
  if (Object.keys(patch).length) await fdb.from("profiles").update(patch).eq("id", profile.id);
};
