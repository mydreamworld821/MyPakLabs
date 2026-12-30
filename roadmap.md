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

## Nurse multi-visit booking with offers
- [x] Patient books up to 7 visits (date + time each) with one offer per visit; every time is locked and shown as booked.
- [x] Nurse dashboard works with Google sign-in: requests with day, date, time, offer and total; accept / decline / complete; Add to Google Calendar; new-request alert and visit reminders while the dashboard is open.
- [x] Full total for all visits is added to the nurse wallet when the nurse accepts the offer (owner's choice).
- [x] My Bookings shows visit number, day, offer and a calendar link.
- [ ] Reminders when the nurse's app is closed: needs a scheduled job and the Firebase service account key (FIREBASE_SERVICE_ACCOUNT), which the owner has not added.
- [ ] Decide whether money already added to the wallet is taken back when an accepted visit is later cancelled.
- [ ] Nurse dashboard parts still on the old backend: emergency jobs, commission payment screenshot upload, nurse registration.

## Nurse availability visibility
- [x] Show the availability tab first, with hourly start times and a date-based available/booked preview.
- [x] Make multi-visit booking prominent and keep its long dialog scrollable on phones.
- [x] Preview verified with an approved Firebase nurse: hourly controls, date preview, unchanged availability save/reload, two booking dates, and phone dialog scrolling.

## Nurse leave and occupied-time enforcement
- [x] Recheck saved leave and weekly availability when submitting, and atomically reject occupied or overlapping nurse visits.
- [x] Verified with Firebase in the browser: leave/day-off rejection, two simultaneous requests with exactly one winner, overlap after visit-length change, and cancellation release. All 48 tests passed; test bookings removed and schedule restored.

## Open (paused 2026-12-30, nothing built yet)
- Remove the patient reward wallet from the web app: Profile wallet tab, wallet discount and earned-credit messages on lab, doctor and nurse booking, admin Wallets page and menu item. Waiting on the owner's answer whether the nurse earnings wallet goes too. Keep the saved wallet data.
- Booking slip link: every new booking (lab, doctor, nurse, pharmacy) gets a private link to a slip page with PDF download, emailed to the patient and the provider.
- Confirm from email: the provider's email carries a Confirm button whose private link confirms the booking, then alerts and emails the patient. Planned through `push-notify` (links made when the patient announces the booking) and a new public function that changes the booking with the Firebase service account; nurse confirmations must also credit the visit.
