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
- [ ] Move to Firebase next: admin and moderator panels, doctor / nurse / pharmacy dashboards (they still read Lovable Cloud, so they do not see new Firebase bookings), emergency nurse requests, wallet credits, chat, reviews.
- [ ] Doctor and nurse emails for a new booking need the booking screens to send the provider's ID.
- [x] Firebase Storage: 155 files copied into folders named after the former buckets; access rules live (firebase/storage.rules).
- [ ] Remaining uploads (provider photos and documents, chat media, admin pictures) still use Lovable Cloud storage; prescription uploads and downloads already use Firebase Storage.
