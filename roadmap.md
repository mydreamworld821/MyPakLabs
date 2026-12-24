# Roadmap

## Flutter App Migration (MyPakLabs)
- [x] Phase 1: Master spec for home page (16 sections) — delivered as paste-ready prompt
- [x] Phase 2: Labs tab PRD — delivered
- [x] Phase 3: Join-As-Nurse frontend PRD — delivered
- [ ] Phase 4: Bottom navigation shell (6 tabs: Home / Labs / Doctors / Pharmacy / Nurse / Me) + Supabase realtime connection — prompt delivered this turn, app build pending on user's side
- [ ] Later: full working pathways per tab (booking flows, carts, auth screens)

## Firebase-only Google Sign-In
- [x] Replace login and account state with Firebase Google only; remove email/password helpers.
- [x] Seven focused tests pass; preview button opens Firebase Google handler and recovers after cancellation.
- [ ] Complete a real Google login (requires the owner to choose their Google account).
- [x] Firebase primary for patients: profiles, lab/doctor/nurse/medicine bookings, lab prescriptions, My Bookings (live) and slip/prescription downloads; access rules in firebase/firestore.rules.
- [x] Admin and moderator panels work with Firebase sign-in: bookings and users from Firebase, everything else through the staff data service; uploads and document links use Firebase Storage.
- [ ] Owner to add the Firebase service account key (secret FIREBASE_SERVICE_ACCOUNT) so the admin Users page shows every Google account's email and can change roles; until then roles are read-only.
- [ ] Admin dashboard role counts and patient emails for booking confirmations still come from the old account list, so people who first signed in with Google are missing there.
- [ ] Move to Firebase next: doctor / nurse / pharmacy / hospital dashboards (they still read Lovable Cloud, so they do not see new Firebase bookings), emergency nurse requests, wallet credits for patients, chat, reviews, provider registration uploads.
- [ ] Doctor and nurse emails for a new booking need the booking screens to send the provider's ID.
- [x] Firebase Storage: 155 files copied into folders named after the former buckets; access rules live (firebase/storage.rules).
- [ ] Remaining uploads (provider photos and documents, chat media, admin pictures) still use Lovable Cloud storage; prescription uploads and downloads already use Firebase Storage.
