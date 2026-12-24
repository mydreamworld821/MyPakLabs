# Architecture
- Use Firebase Authentication as the only app login authority, with Google as the only login provider; the owner explicitly replaced Lovable Cloud OAuth.
- Preserve Firebase UIDs when adapting users for existing screens; never fabricate a Lovable Cloud session or grant roles by email. Only Firebase-signed custom claims may grant elevated roles.
- Existing service data still uses Lovable Cloud until explicitly migrated; Firebase sign-in alone does not authorize those requests.
- Backend functions that act for a user verify the Firebase ID token with `supabase/functions/_shared/caller.ts`, and the app calls them through `src/lib/invokeFunction.ts`; the token is the only proof of identity those functions accept.
- Firebase Storage uses one bucket whose top-level folders are named after the former Lovable Cloud buckets; its access rules live in `firebase/storage.rules` and are published with the Rules API, so edit that file rather than the console.
