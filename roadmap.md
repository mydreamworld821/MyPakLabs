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
- [ ] Service data migration: bookings, wallets, profiles, and admin still use Lovable Cloud; depends on Firebase access rules and service-by-service migration (outside this login-only change).
- [x] Firebase Storage: 155 files copied into folders named after the former buckets; access rules live (firebase/storage.rules).
- [ ] App uploads, pictures and booking-slip downloads still read from Lovable Cloud storage; switch them to Firebase Storage.
