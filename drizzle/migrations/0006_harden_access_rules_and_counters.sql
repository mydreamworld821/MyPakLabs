-- ===== Role lookups: only about yourself, unless the backend asks =====
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT (COALESCE(auth.role(), '') NOT IN ('anon', 'authenticated') OR _user_id = auth.uid())
     AND EXISTS (
       SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
     )
$function$;

CREATE OR REPLACE FUNCTION public.get_user_role(_user_id uuid)
 RETURNS app_role
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT role
  FROM public.user_roles
  WHERE user_id = _user_id
    AND (COALESCE(auth.role(), '') NOT IN ('anon', 'authenticated') OR _user_id = auth.uid())
  LIMIT 1
$function$;
REVOKE EXECUTE ON FUNCTION public.get_user_role(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_user_role(uuid) TO authenticated, service_role;

-- ===== Backend-only actions =====
REVOKE EXECUTE ON FUNCTION public.increment_video_view(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.increment_download_count(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.check_nurse_payment_status() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.generate_booking_unique_id(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_next_order_sequence(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_nurse_booked_times(uuid, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_video_view(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.increment_download_count(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.check_nurse_payment_status() TO service_role;
GRANT EXECUTE ON FUNCTION public.generate_booking_unique_id(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_next_order_sequence(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_nurse_booked_times(uuid, date) TO service_role;

-- ===== Chat receipts: only a participant, only for themselves =====
CREATE OR REPLACE FUNCTION public.mark_messages_delivered(p_room_id uuid, p_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF COALESCE(auth.role(), '') IN ('anon', 'authenticated') AND (
       auth.uid() IS NULL OR auth.uid() <> p_user_id OR NOT EXISTS (
         SELECT 1 FROM public.chat_rooms r
          WHERE r.id = p_room_id
            AND (r.patient_id = auth.uid()
                 OR EXISTS (SELECT 1 FROM public.doctors d WHERE d.id = r.doctor_id AND d.user_id = auth.uid())))) THEN
    RAISE EXCEPTION 'Not allowed.' USING ERRCODE = '42501';
  END IF;
  UPDATE public.chat_messages
  SET status = 'delivered'
  WHERE room_id = p_room_id
    AND sender_id != p_user_id
    AND status = 'sent';
END;
$function$;

CREATE OR REPLACE FUNCTION public.mark_messages_read(p_room_id uuid, p_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF COALESCE(auth.role(), '') IN ('anon', 'authenticated') AND (
       auth.uid() IS NULL OR auth.uid() <> p_user_id OR NOT EXISTS (
         SELECT 1 FROM public.chat_rooms r
          WHERE r.id = p_room_id
            AND (r.patient_id = auth.uid()
                 OR EXISTS (SELECT 1 FROM public.doctors d WHERE d.id = r.doctor_id AND d.user_id = auth.uid())))) THEN
    RAISE EXCEPTION 'Not allowed.' USING ERRCODE = '42501';
  END IF;
  UPDATE public.chat_messages
  SET status = 'read', is_read = true, read_at = NOW()
  WHERE room_id = p_room_id
    AND sender_id != p_user_id
    AND status != 'read';
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.mark_messages_delivered(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.mark_messages_read(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_messages_delivered(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mark_messages_read(uuid, uuid) TO authenticated, service_role;

-- ===== One count per visitor per day (written only by the backend) =====
CREATE TABLE public.counted_events (
  kind text NOT NULL CHECK (kind IN ('video_view', 'app_download')),
  item_id uuid NOT NULL,
  visitor text NOT NULL,
  day date NOT NULL DEFAULT ((now() AT TIME ZONE 'Asia/Karachi')::date),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, item_id, visitor, day)
);
GRANT ALL ON public.counted_events TO service_role;
ALTER TABLE public.counted_events ENABLE ROW LEVEL SECURITY;

-- ===== Doctor review notes: private to staff =====
CREATE TABLE public.doctor_review_notes (
  doctor_id uuid PRIMARY KEY REFERENCES public.doctors(id) ON DELETE CASCADE,
  admin_notes text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.doctor_review_notes TO service_role;
ALTER TABLE public.doctor_review_notes ENABLE ROW LEVEL SECURITY;

INSERT INTO public.doctor_review_notes (doctor_id, admin_notes)
SELECT id, admin_notes FROM public.doctors WHERE admin_notes IS NOT NULL;
UPDATE public.doctors SET admin_notes = NULL WHERE admin_notes IS NOT NULL;
COMMENT ON COLUMN public.doctors.admin_notes IS 'DEPRECATED: replaced by doctor_review_notes.admin_notes';

CREATE OR REPLACE FUNCTION public.keep_doctor_notes_private()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  NEW.admin_notes := NULL;
  RETURN NEW;
END $function$;
REVOKE EXECUTE ON FUNCTION public.keep_doctor_notes_private() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER keep_doctor_notes_private BEFORE INSERT OR UPDATE ON public.doctors
  FOR EACH ROW EXECUTE FUNCTION public.keep_doctor_notes_private();

-- ===== Submission dates cannot be chosen by the sender =====
CREATE OR REPLACE FUNCTION public.pin_created_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF public.is_privileged_writer() THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.created_at := now();
  ELSE
    NEW.created_at := OLD.created_at;
  END IF;
  RETURN NEW;
END $function$;
REVOKE EXECUTE ON FUNCTION public.pin_created_at() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER pin_created_at BEFORE INSERT OR UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.pin_created_at();
CREATE TRIGGER pin_created_at BEFORE INSERT OR UPDATE ON public.prescriptions
  FOR EACH ROW EXECUTE FUNCTION public.pin_created_at();
CREATE TRIGGER pin_created_at BEFORE INSERT OR UPDATE ON public.partners
  FOR EACH ROW EXECUTE FUNCTION public.pin_created_at();
CREATE TRIGGER pin_created_at BEFORE INSERT OR UPDATE ON public.surgery_inquiries
  FOR EACH ROW EXECUTE FUNCTION public.pin_created_at();

-- ===== Appointments =====
CREATE OR REPLACE FUNCTION public.guard_appointment_writes()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_is_doctor boolean;
BEGIN
  IF public.is_privileged_writer() THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.status := 'pending';
    NEW.created_at := now();
    NEW.confirmed_at := NULL;
    NEW.cancelled_at := NULL;
    NEW.completed_at := NULL;
    NEW.consultation_notes := NULL;
    NEW.prescription_url := NULL;
    NEW.prescription_uploaded_at := NULL;
    RETURN NEW;
  END IF;

  NEW.patient_id := OLD.patient_id;
  NEW.doctor_id := OLD.doctor_id;
  NEW.created_at := OLD.created_at;
  -- A finished appointment stays finished.
  IF OLD.status IN ('completed', 'cancelled', 'no_show') AND NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'A finished appointment cannot be reopened.' USING ERRCODE = '42501';
  END IF;
  SELECT EXISTS (SELECT 1 FROM public.doctors d
                  WHERE d.id = OLD.doctor_id AND d.user_id = auth.uid() AND d.status = 'approved')
    INTO v_is_doctor;
  IF v_is_doctor THEN RETURN NEW; END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
     AND NOT (NEW.status = 'cancelled' AND OLD.status IN ('pending', 'confirmed')) THEN
    RAISE EXCEPTION 'Patients can only cancel a pending or confirmed appointment.' USING ERRCODE = '42501';
  END IF;
  NEW.fee := OLD.fee;
  NEW.unique_id := OLD.unique_id;
  NEW.consultation_type := OLD.consultation_type;
  NEW.confirmed_at := OLD.confirmed_at;
  NEW.completed_at := OLD.completed_at;
  NEW.consultation_notes := OLD.consultation_notes;
  NEW.prescription_url := OLD.prescription_url;
  NEW.prescription_uploaded_at := OLD.prescription_uploaded_at;
  RETURN NEW;
END $function$;

DROP POLICY "Doctors can update their appointments" ON public.appointments;
CREATE POLICY "Doctors can update their appointments" ON public.appointments
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.doctors d
                  WHERE d.id = appointments.doctor_id AND d.user_id = (SELECT auth.uid()) AND d.status = 'approved'));
DROP POLICY "Doctors can view their appointments" ON public.appointments;
CREATE POLICY "Doctors can view their appointments" ON public.appointments
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.doctors d
                  WHERE d.id = appointments.doctor_id AND d.user_id = (SELECT auth.uid()) AND d.status = 'approved'));

-- ===== Nurse bookings (scheduled visits are booked in Firebase) =====
DROP POLICY "Anyone can create booking inquiries" ON public.nurse_bookings;

CREATE OR REPLACE FUNCTION public.guard_nurse_booking_updates()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF public.is_privileged_writer() THEN RETURN NEW; END IF;
  NEW.patient_id := OLD.patient_id;
  NEW.nurse_id := OLD.nurse_id;
  NEW.created_at := OLD.created_at;
  IF OLD.status IN ('completed', 'cancelled') AND NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'A finished booking cannot be reopened.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $function$;
REVOKE EXECUTE ON FUNCTION public.guard_nurse_booking_updates() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER guard_nurse_booking_updates BEFORE UPDATE ON public.nurse_bookings
  FOR EACH ROW EXECUTE FUNCTION public.guard_nurse_booking_updates();

-- ===== Medicine orders =====
CREATE OR REPLACE FUNCTION public.guard_medicine_order_updates()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF public.is_privileged_writer() THEN RETURN NEW; END IF;
  NEW.user_id := OLD.user_id;
  NEW.store_id := OLD.store_id;
  NEW.created_at := OLD.created_at;
  IF OLD.status IN ('delivered', 'cancelled') AND NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'A delivered or cancelled order cannot be reopened.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $function$;
REVOKE EXECUTE ON FUNCTION public.guard_medicine_order_updates() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER guard_medicine_order_updates BEFORE UPDATE ON public.medicine_orders
  FOR EACH ROW EXECUTE FUNCTION public.guard_medicine_order_updates();

-- ===== Emergency requests and offers =====
CREATE OR REPLACE FUNCTION public.guard_emergency_request_updates()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF public.is_privileged_writer() THEN RETURN NEW; END IF;
  NEW.patient_id := OLD.patient_id;
  NEW.created_at := OLD.created_at;
  IF OLD.status::text IN ('completed', 'cancelled') AND NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'A finished request cannot be reopened.' USING ERRCODE = '42501';
  END IF;
  IF NEW.status::text = 'live' AND OLD.status::text <> 'live' THEN
    RAISE EXCEPTION 'A request cannot go back to open.' USING ERRCODE = '42501';
  END IF;
  -- Only the patient picks the nurse, and only while the request is still open.
  IF auth.uid() IS DISTINCT FROM OLD.patient_id OR OLD.status::text <> 'live' THEN
    NEW.accepted_nurse_id := OLD.accepted_nurse_id;
    NEW.accepted_offer_id := OLD.accepted_offer_id;
  END IF;
  RETURN NEW;
END $function$;
REVOKE EXECUTE ON FUNCTION public.guard_emergency_request_updates() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER guard_emergency_request_updates BEFORE UPDATE ON public.emergency_nursing_requests
  FOR EACH ROW EXECUTE FUNCTION public.guard_emergency_request_updates();

CREATE OR REPLACE FUNCTION public.guard_nurse_offer_writes()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_is_patient boolean;
BEGIN
  IF public.is_privileged_writer() THEN RETURN NEW; END IF;

  -- An offer always stays with its nurse and its request.
  NEW.nurse_id := OLD.nurse_id;
  NEW.request_id := OLD.request_id;

  SELECT EXISTS (SELECT 1 FROM public.emergency_nursing_requests r
                  WHERE r.id = OLD.request_id AND r.patient_id = auth.uid())
    INTO v_is_patient;

  IF NEW.status = 'accepted' AND OLD.status IS DISTINCT FROM 'accepted' THEN
    -- Only the patient who asked for help can accept an offer.
    IF NOT v_is_patient THEN
      RAISE EXCEPTION 'Only the patient can accept an offer.' USING ERRCODE = '42501';
    END IF;
    -- And only while the request is still open.
    IF NOT EXISTS (SELECT 1 FROM public.emergency_nursing_requests r
                    WHERE r.id = OLD.request_id AND r.status::text = 'live') THEN
      RAISE EXCEPTION 'This request is no longer open.' USING ERRCODE = '42501';
    END IF;
  END IF;

  -- Once accepted, the agreed price is final.
  IF OLD.status = 'accepted'
     OR EXISTS (SELECT 1 FROM public.emergency_nursing_requests r WHERE r.accepted_offer_id = OLD.id) THEN
    NEW.offered_price := OLD.offered_price;
    NEW.patient_counter_price := OLD.patient_counter_price;
    IF NOT v_is_patient THEN
      NEW.status := OLD.status;
    END IF;
  END IF;

  RETURN NEW;
END $function$;

DROP POLICY "Nurses can create offers" ON public.nurse_offers;
CREATE POLICY "Nurses can create offers" ON public.nurse_offers
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.nurses n
             WHERE n.user_id = (SELECT auth.uid()) AND n.id = nurse_offers.nurse_id AND n.status = 'approved')
    AND NOT EXISTS (SELECT 1 FROM public.nurse_wallets w
                     WHERE w.nurse_id = nurse_offers.nurse_id AND w.is_suspended)
    AND NOT EXISTS (SELECT 1 FROM public.emergency_nursing_requests r
                     WHERE r.id = nurse_offers.request_id AND r.patient_id = (SELECT auth.uid()))
  );

DROP POLICY "Nurses can manage their tracking" ON public.nurse_emergency_tracking;
CREATE POLICY "Nurses can manage their tracking" ON public.nurse_emergency_tracking
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.nurses n
                  WHERE n.user_id = (SELECT auth.uid()) AND n.id = nurse_emergency_tracking.nurse_id AND n.status = 'approved'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.nurses n
                  WHERE n.user_id = (SELECT auth.uid()) AND n.id = nurse_emergency_tracking.nurse_id AND n.status = 'approved'));

-- ===== Nurses =====
DROP POLICY "Nurses can update own profile" ON public.nurses;
CREATE POLICY "Nurses can update own profile" ON public.nurses
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id AND status <> 'suspended')
  WITH CHECK ((SELECT auth.uid()) = user_id AND status <> 'suspended');

DROP POLICY "Anyone can view nurse hospitals" ON public.nurse_hospitals;
CREATE POLICY "Anyone can view nurse hospitals" ON public.nurse_hospitals
  FOR SELECT TO anon, authenticated
  USING (nurse_id IN (SELECT pn.id FROM public.public_nurses pn WHERE pn.status = 'approved'));

DROP POLICY "Nurses can view commission settings" ON public.commission_settings;
CREATE POLICY "Nurses can view commission settings" ON public.commission_settings
  FOR SELECT TO authenticated
  USING (is_active = true AND EXISTS (SELECT 1 FROM public.nurses n WHERE n.user_id = (SELECT auth.uid())));

DROP POLICY "Nurses can create commission payments" ON public.nurse_commission_payments;
CREATE POLICY "Nurses can create commission payments" ON public.nurse_commission_payments
  FOR INSERT TO authenticated
  WITH CHECK (
    status = 'pending' AND admin_notes IS NULL AND reviewed_by IS NULL AND reviewed_at IS NULL
    AND EXISTS (SELECT 1 FROM public.nurses n
                 WHERE n.id = nurse_commission_payments.nurse_id AND n.user_id = (SELECT auth.uid()))
    AND EXISTS (SELECT 1 FROM public.nurse_wallets w
                 WHERE w.id = nurse_commission_payments.wallet_id AND w.nurse_id = nurse_commission_payments.nurse_id)
  );

-- ===== Hidden content stays hidden =====
DROP POLICY "Homepage sections are publicly readable" ON public.homepage_sections;
CREATE POLICY "Homepage sections are publicly readable" ON public.homepage_sections
  FOR SELECT TO anon, authenticated USING (is_visible = true);

DROP POLICY "Hero settings are publicly readable" ON public.hero_settings;
CREATE POLICY "Hero settings are publicly readable" ON public.hero_settings
  FOR SELECT TO anon, authenticated USING (is_active = true);

DROP POLICY "Health packages are viewable by everyone" ON public.health_packages;
CREATE POLICY "Health packages are viewable by everyone" ON public.health_packages
  FOR SELECT TO anon, authenticated USING (is_active = true);

DROP POLICY "Anyone can view hospital doctors" ON public.hospital_doctors;
CREATE POLICY "Anyone can view hospital doctors" ON public.hospital_doctors
  FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.hospitals h WHERE h.id = hospital_doctors.hospital_id AND h.is_active = true));

DROP POLICY "Anyone can view active practice locations" ON public.doctor_practice_locations;
CREATE POLICY "Anyone can view active practice locations" ON public.doctor_practice_locations
  FOR SELECT TO anon, authenticated
  USING (is_active = true AND EXISTS (SELECT 1 FROM public.doctors d
                                       WHERE d.id = doctor_practice_locations.doctor_id AND d.status = 'approved'));

DROP POLICY "Anyone can view review replies" ON public.review_replies;
CREATE POLICY "Anyone can view review replies" ON public.review_replies
  FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.reviews r WHERE r.id = review_replies.review_id AND r.status = 'approved'));

-- ===== Doctor videos =====
DROP POLICY "Anyone can view active doctor videos" ON public.doctor_profile_videos;
CREATE POLICY "Anyone can view active doctor videos" ON public.doctor_profile_videos
  FOR SELECT TO anon, authenticated
  USING (is_active = true AND EXISTS (SELECT 1 FROM public.doctors d
                                       WHERE d.id = doctor_profile_videos.doctor_id AND d.status = 'approved'));

DROP POLICY "Anyone can view reactions" ON public.doctor_video_reactions;
CREATE POLICY "Anyone can view reactions" ON public.doctor_video_reactions
  FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.doctor_profile_videos v
                  WHERE v.id = doctor_video_reactions.video_id AND v.is_active = true));

CREATE OR REPLACE FUNCTION public.guard_video_counters()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF public.is_privileged_writer() THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.views_count := 0;
    NEW.likes_count := 0;
    NEW.helpful_count := 0;
    NEW.hearts_count := 0;
  ELSE
    NEW.views_count := OLD.views_count;
    NEW.likes_count := OLD.likes_count;
    NEW.helpful_count := OLD.helpful_count;
    NEW.hearts_count := OLD.hearts_count;
  END IF;
  RETURN NEW;
END $function$;
REVOKE EXECUTE ON FUNCTION public.guard_video_counters() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER guard_video_counters BEFORE INSERT OR UPDATE ON public.doctor_profile_videos
  FOR EACH ROW EXECUTE FUNCTION public.guard_video_counters();

-- ===== Health Hub =====
CREATE OR REPLACE FUNCTION public.guard_health_post_writes()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF public.is_privileged_writer() THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.created_at := now();
    NEW.likes_count := 0;
    NEW.comments_count := 0;
    NEW.views_count := 0;
  ELSE
    NEW.created_at := OLD.created_at;
    NEW.likes_count := OLD.likes_count;
    NEW.comments_count := OLD.comments_count;
    NEW.views_count := OLD.views_count;
  END IF;
  RETURN NEW;
END $function$;
REVOKE EXECUTE ON FUNCTION public.guard_health_post_writes() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER guard_health_post_writes BEFORE INSERT OR UPDATE ON public.health_posts
  FOR EACH ROW EXECUTE FUNCTION public.guard_health_post_writes();

DROP POLICY "Doctors can update own posts" ON public.health_posts;
CREATE POLICY "Doctors can update own posts" ON public.health_posts
  FOR UPDATE TO authenticated
  USING (author_type = 'doctor' AND EXISTS (SELECT 1 FROM public.doctors d
          WHERE d.id = health_posts.doctor_id AND d.user_id = (SELECT auth.uid()) AND d.status = 'approved'))
  WITH CHECK (author_type = 'doctor' AND EXISTS (SELECT 1 FROM public.doctors d
          WHERE d.id = health_posts.doctor_id AND d.user_id = (SELECT auth.uid()) AND d.status = 'approved'));

DROP POLICY "Anyone can view likes" ON public.health_post_likes;
CREATE POLICY "Anyone can view likes" ON public.health_post_likes
  FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.health_posts p WHERE p.id = health_post_likes.post_id AND p.is_published = true));

DROP POLICY "Authenticated users can create comments" ON public.health_post_comments;
CREATE POLICY "Authenticated users can create comments" ON public.health_post_comments
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND ((COALESCE(is_doctor_reply, false) = false AND doctor_id IS NULL)
         OR EXISTS (SELECT 1 FROM public.doctors d
                     WHERE d.id = health_post_comments.doctor_id AND d.user_id = (SELECT auth.uid()) AND d.status = 'approved'))
  );
DROP POLICY "Users can update own comments" ON public.health_post_comments;
CREATE POLICY "Users can update own comments" ON public.health_post_comments
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND ((COALESCE(is_doctor_reply, false) = false AND doctor_id IS NULL)
         OR EXISTS (SELECT 1 FROM public.doctors d
                     WHERE d.id = health_post_comments.doctor_id AND d.user_id = (SELECT auth.uid()) AND d.status = 'approved'))
  );

-- ===== Old file storage: uploads and staff links now go through Firebase Storage =====
DROP POLICY "Anyone can upload partner logo images" ON storage.objects;
DROP POLICY "Anyone can view health post images" ON storage.objects;
DROP POLICY "Admins can view all nurse documents" ON storage.objects;
DROP POLICY "Admins can view all doctor documents" ON storage.objects;