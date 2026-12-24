-- ============ helper ============
CREATE OR REPLACE FUNCTION public.is_privileged_writer()
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN RETURN true; END IF;
  IF current_user = 'anon' OR auth.uid() IS NULL THEN RETURN false; END IF;
  RETURN public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'moderator');
END $$;

-- ============ provider approval fields ============
CREATE OR REPLACE FUNCTION public.guard_provider_review_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF public.is_privileged_writer() THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.status := 'pending';
    NEW.is_featured := false;
    NEW.featured_order := 0;
    NEW.rating := 0;
    NEW.review_count := 0;
    NEW.admin_notes := NULL;
    NEW.reviewed_by := NULL;
    NEW.reviewed_at := NULL;
  ELSE
    IF NOT (OLD.status = 'rejected' AND NEW.status = 'pending') THEN
      NEW.status := OLD.status;
    END IF;
    NEW.user_id := OLD.user_id;
    NEW.is_featured := OLD.is_featured;
    NEW.featured_order := OLD.featured_order;
    NEW.rating := OLD.rating;
    NEW.review_count := OLD.review_count;
    NEW.admin_notes := OLD.admin_notes;
    NEW.reviewed_by := OLD.reviewed_by;
    NEW.reviewed_at := OLD.reviewed_at;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS guard_doctor_review_fields ON public.doctors;
CREATE TRIGGER guard_doctor_review_fields BEFORE INSERT OR UPDATE ON public.doctors
  FOR EACH ROW EXECUTE FUNCTION public.guard_provider_review_fields();
DROP TRIGGER IF EXISTS guard_nurse_review_fields ON public.nurses;
CREATE TRIGGER guard_nurse_review_fields BEFORE INSERT OR UPDATE ON public.nurses
  FOR EACH ROW EXECUTE FUNCTION public.guard_provider_review_fields();
DROP TRIGGER IF EXISTS guard_store_review_fields ON public.medical_stores;
CREATE TRIGGER guard_store_review_fields BEFORE INSERT OR UPDATE ON public.medical_stores
  FOR EACH ROW EXECUTE FUNCTION public.guard_provider_review_fields();

DROP POLICY IF EXISTS "Authenticated users can create doctor profile" ON public.doctors;
CREATE POLICY "Users can create own doctor profile" ON public.doctors
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "Authenticated users can create nurse profile" ON public.nurses;
CREATE POLICY "Users can create own nurse profile" ON public.nurses
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "Authenticated users can create store registration" ON public.medical_stores;
CREATE POLICY "Users can create own store registration" ON public.medical_stores
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "Store owners can update own store" ON public.medical_stores;
CREATE POLICY "Store owners can update own store" ON public.medical_stores
  FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);

-- ============ appointments ============
CREATE OR REPLACE FUNCTION public.guard_appointment_writes()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  v_is_doctor boolean;
BEGIN
  IF public.is_privileged_writer() THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.status := 'pending';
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
  SELECT EXISTS (SELECT 1 FROM public.doctors d WHERE d.id = OLD.doctor_id AND d.user_id = auth.uid())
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
END $$;
DROP TRIGGER IF EXISTS guard_appointment_writes ON public.appointments;
CREATE TRIGGER guard_appointment_writes BEFORE INSERT OR UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.guard_appointment_writes();

-- ============ prescriptions ============
CREATE OR REPLACE FUNCTION public.guard_prescription_writes()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF public.is_privileged_writer() THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.status := 'pending_review';
    NEW.approved_tests := '[]'::jsonb;
    NEW.admin_notes := NULL;
    NEW.reviewed_by := NULL;
    NEW.reviewed_at := NULL;
  ELSE
    NEW.user_id := OLD.user_id;
    NEW.status := OLD.status;
    NEW.approved_tests := OLD.approved_tests;
    NEW.admin_notes := OLD.admin_notes;
    NEW.reviewed_by := OLD.reviewed_by;
    NEW.reviewed_at := OLD.reviewed_at;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_prescription_writes ON public.prescriptions;
CREATE TRIGGER guard_prescription_writes BEFORE INSERT OR UPDATE ON public.prescriptions
  FOR EACH ROW EXECUTE FUNCTION public.guard_prescription_writes();

-- ============ lab orders ============
CREATE OR REPLACE FUNCTION public.guard_order_updates()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF public.is_privileged_writer() THEN RETURN NEW; END IF;
  NEW.unique_id := OLD.unique_id;
  NEW.user_id := OLD.user_id;
  NEW.lab_id := OLD.lab_id;
  NEW.prescription_id := OLD.prescription_id;
  NEW.tests := OLD.tests;
  NEW.original_total := OLD.original_total;
  NEW.discount_percentage := OLD.discount_percentage;
  NEW.discounted_total := OLD.discounted_total;
  NEW.validity_date := OLD.validity_date;
  IF NEW.status IS DISTINCT FROM OLD.status
     AND NOT (NEW.status = 'cancelled' AND OLD.status IN ('pending', 'confirmed')) THEN
    NEW.status := OLD.status;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_order_updates ON public.orders;
CREATE TRIGGER guard_order_updates BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.guard_order_updates();

-- ============ patient wallets ============
CREATE OR REPLACE FUNCTION public.guard_wallet_balance()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN RETURN NEW; END IF;
  IF auth.uid() IS NOT NULL AND public.has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.total_credits := 0;
  ELSE
    NEW.total_credits := OLD.total_credits;
    NEW.user_id := OLD.user_id;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_wallet_balance ON public.wallets;
CREATE TRIGGER guard_wallet_balance BEFORE INSERT OR UPDATE ON public.wallets
  FOR EACH ROW EXECUTE FUNCTION public.guard_wallet_balance();

CREATE UNIQUE INDEX IF NOT EXISTS wallet_transactions_unique_booking_credit
  ON public.wallet_transactions (user_id, service_type, reference_id)
  WHERE type = 'credit' AND reference_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.add_wallet_credits(p_user_id uuid, p_credits integer, p_service_type text, p_reference_id text DEFAULT NULL::text, p_description text DEFAULT NULL::text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  v_wallet_id UUID;
  v_uid UUID := auth.uid();
  v_trusted BOOLEAN;
  v_per INTEGER;
  v_enabled BOOLEAN;
  v_owned BOOLEAN;
BEGIN
  IF p_credits IS NULL OR p_credits <= 0 THEN
    RAISE EXCEPTION 'Credits must be a positive number.' USING ERRCODE = '22023';
  END IF;

  v_trusted := COALESCE(auth.role(), '') NOT IN ('anon', 'authenticated')
            OR (v_uid IS NOT NULL AND public.has_role(v_uid, 'admin'));

  IF NOT v_trusted THEN
    IF v_uid IS NULL OR v_uid <> p_user_id THEN
      RAISE EXCEPTION 'Not allowed.' USING ERRCODE = '42501';
    END IF;
    SELECT credits_per_booking, is_enabled INTO v_per, v_enabled FROM wallet_settings LIMIT 1;
    IF NOT COALESCE(v_enabled, true) OR p_reference_id IS NULL OR p_credits <> COALESCE(v_per, 10) THEN
      RAISE EXCEPTION 'Not allowed.' USING ERRCODE = '42501';
    END IF;
    v_owned := CASE p_service_type
      WHEN 'lab_test' THEN EXISTS (SELECT 1 FROM orders WHERE unique_id = p_reference_id AND user_id = v_uid)
      WHEN 'doctor_appointment' THEN EXISTS (SELECT 1 FROM appointments WHERE unique_id = p_reference_id AND patient_id = v_uid)
      WHEN 'nursing_booking' THEN EXISTS (SELECT 1 FROM nurse_bookings WHERE unique_id = p_reference_id AND patient_id = v_uid)
      ELSE false END;
    IF NOT v_owned THEN
      RAISE EXCEPTION 'Not allowed.' USING ERRCODE = '42501';
    END IF;
    IF EXISTS (SELECT 1 FROM wallet_transactions
               WHERE user_id = v_uid AND type = 'credit'
                 AND service_type = p_service_type AND reference_id = p_reference_id) THEN
      RETURN;
    END IF;
  END IF;

  SELECT id INTO v_wallet_id FROM wallets WHERE user_id = p_user_id;
  IF v_wallet_id IS NULL THEN
    INSERT INTO wallets (user_id, total_credits) VALUES (p_user_id, 0) RETURNING id INTO v_wallet_id;
  END IF;

  UPDATE wallets SET total_credits = total_credits + p_credits WHERE id = v_wallet_id;

  INSERT INTO wallet_transactions (user_id, wallet_id, type, credits, service_type, reference_id, description)
  VALUES (p_user_id, v_wallet_id, 'credit', p_credits, p_service_type, p_reference_id, p_description);
END;
$function$;

CREATE OR REPLACE FUNCTION public.deduct_wallet_credits(p_user_id uuid, p_credits integer, p_service_type text, p_reference_id text DEFAULT NULL::text, p_description text DEFAULT NULL::text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  v_wallet_id UUID;
  v_uid UUID := auth.uid();
BEGIN
  IF p_credits IS NULL OR p_credits <= 0 THEN
    RAISE EXCEPTION 'Credits must be a positive number.' USING ERRCODE = '22023';
  END IF;
  IF COALESCE(auth.role(), '') IN ('anon', 'authenticated')
     AND NOT (v_uid IS NOT NULL AND (v_uid = p_user_id OR public.has_role(v_uid, 'admin'))) THEN
    RAISE EXCEPTION 'Not allowed.' USING ERRCODE = '42501';
  END IF;

  UPDATE wallets SET total_credits = total_credits - p_credits
   WHERE user_id = p_user_id AND total_credits >= p_credits
  RETURNING id INTO v_wallet_id;

  IF v_wallet_id IS NULL THEN
    RETURN FALSE;
  END IF;

  INSERT INTO wallet_transactions (user_id, wallet_id, type, credits, service_type, reference_id, description)
  VALUES (p_user_id, v_wallet_id, 'debit', p_credits, p_service_type, p_reference_id, p_description);

  RETURN TRUE;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.add_wallet_credits(uuid, integer, text, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.deduct_wallet_credits(uuid, integer, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_wallet_credits(uuid, integer, text, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.deduct_wallet_credits(uuid, integer, text, text, text) TO authenticated, service_role;

-- ============ nurse earnings ============
CREATE UNIQUE INDEX IF NOT EXISTS nurse_wallet_transactions_unique_booking
  ON public.nurse_wallet_transactions (booking_type, booking_id);

CREATE OR REPLACE FUNCTION public.add_nurse_earnings(p_nurse_id uuid, p_booking_type text, p_booking_id uuid, p_amount numeric)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  v_wallet_id UUID;
  v_commission_rate NUMERIC;
  v_commission_amount NUMERIC;
  v_net_amount NUMERIC;
  v_uid UUID := auth.uid();
  v_staff BOOLEAN;
  v_nurse_user UUID;
  v_nurse_status TEXT;
  v_fee INTEGER;
  v_patient UUID;
  v_amount NUMERIC;
BEGIN
  v_staff := COALESCE(auth.role(), '') NOT IN ('anon', 'authenticated')
          OR (v_uid IS NOT NULL AND (public.has_role(v_uid, 'admin') OR public.has_role(v_uid, 'moderator')));

  SELECT user_id, status, per_visit_fee INTO v_nurse_user, v_nurse_status, v_fee
    FROM nurses WHERE id = p_nurse_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nurse not found.' USING ERRCODE = '42501';
  END IF;
  IF NOT v_staff AND (v_uid IS NULL OR v_nurse_user IS DISTINCT FROM v_uid OR v_nurse_status <> 'approved') THEN
    RAISE EXCEPTION 'Not allowed.' USING ERRCODE = '42501';
  END IF;

  -- The amount always comes from the completed job, never from the caller.
  IF p_booking_type = 'emergency' THEN
    SELECT r.patient_id,
           COALESCE(
             (SELECT o.offered_price FROM nurse_offers o WHERE o.id = r.accepted_offer_id AND o.nurse_id = p_nurse_id),
             (SELECT o.offered_price FROM nurse_offers o
               WHERE o.request_id = r.id AND o.nurse_id = p_nurse_id AND o.status = 'accepted'
               ORDER BY o.updated_at DESC LIMIT 1))
      INTO v_patient, v_amount
      FROM emergency_nursing_requests r
     WHERE r.id = p_booking_id AND r.accepted_nurse_id = p_nurse_id AND r.status = 'completed';
  ELSE
    SELECT b.patient_id, COALESCE(v_fee, 500)
      INTO v_patient, v_amount
      FROM nurse_bookings b
     WHERE b.id = p_booking_id AND b.nurse_id = p_nurse_id AND b.status = 'completed';
  END IF;

  IF NOT FOUND OR v_amount IS NULL OR v_amount <= 0 THEN
    RAISE EXCEPTION 'No completed job found for this nurse.' USING ERRCODE = '42501';
  END IF;
  IF v_patient IS NOT NULL AND v_patient = v_nurse_user THEN
    RAISE EXCEPTION 'A nurse cannot earn from their own booking.' USING ERRCODE = '42501';
  END IF;

  -- Each job is credited once.
  PERFORM pg_advisory_xact_lock(hashtext(p_booking_type || ':' || p_booking_id::text));
  IF EXISTS (SELECT 1 FROM nurse_wallet_transactions
             WHERE booking_type = p_booking_type AND booking_id = p_booking_id) THEN
    RETURN;
  END IF;

  SELECT commission_percentage INTO v_commission_rate FROM commission_settings WHERE is_active = true LIMIT 1;
  IF v_commission_rate IS NULL THEN
    v_commission_rate := 10;
  END IF;

  v_commission_amount := (v_amount * v_commission_rate) / 100;
  v_net_amount := v_amount - v_commission_amount;

  SELECT id INTO v_wallet_id FROM nurse_wallets WHERE nurse_id = p_nurse_id;

  IF v_wallet_id IS NULL THEN
    INSERT INTO nurse_wallets (nurse_id, total_earnings, total_commission_owed, pending_commission)
    VALUES (p_nurse_id, v_amount, v_commission_amount, v_commission_amount)
    RETURNING id INTO v_wallet_id;
  ELSE
    UPDATE nurse_wallets
    SET total_earnings = total_earnings + v_amount,
        total_commission_owed = total_commission_owed + v_commission_amount,
        pending_commission = pending_commission + v_commission_amount,
        updated_at = now()
    WHERE id = v_wallet_id;
  END IF;

  INSERT INTO nurse_wallet_transactions (nurse_id, wallet_id, booking_type, booking_id, amount, commission_amount, net_amount)
  VALUES (p_nurse_id, v_wallet_id, p_booking_type, p_booking_id, v_amount, v_commission_amount, v_net_amount);
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.add_nurse_earnings(uuid, text, uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_nurse_earnings(uuid, text, uuid, numeric) TO authenticated, service_role;

-- ============ suspended nurses lose access ============
DROP POLICY IF EXISTS "Nurses can view their accepted requests" ON public.emergency_nursing_requests;
CREATE POLICY "Nurses can view their accepted requests" ON public.emergency_nursing_requests
  FOR SELECT TO authenticated USING (EXISTS (
    SELECT 1 FROM public.nurses n
     WHERE n.user_id = (SELECT auth.uid()) AND n.id = emergency_nursing_requests.accepted_nurse_id AND n.status = 'approved'));
DROP POLICY IF EXISTS "Nurses can update their assigned requests" ON public.emergency_nursing_requests;
CREATE POLICY "Nurses can update their assigned requests" ON public.emergency_nursing_requests
  FOR UPDATE TO authenticated USING (EXISTS (
    SELECT 1 FROM public.nurses n
     WHERE n.user_id = (SELECT auth.uid()) AND n.id = emergency_nursing_requests.accepted_nurse_id AND n.status = 'approved'));

DROP POLICY IF EXISTS "Nurses can view own offers" ON public.nurse_offers;
CREATE POLICY "Nurses can view own offers" ON public.nurse_offers
  FOR SELECT TO authenticated USING (EXISTS (
    SELECT 1 FROM public.nurses n
     WHERE n.user_id = (SELECT auth.uid()) AND n.id = nurse_offers.nurse_id AND n.status = 'approved'));
DROP POLICY IF EXISTS "Nurses can update own offers" ON public.nurse_offers;
CREATE POLICY "Nurses can update own offers" ON public.nurse_offers
  FOR UPDATE TO authenticated USING (EXISTS (
    SELECT 1 FROM public.nurses n
     WHERE n.user_id = (SELECT auth.uid()) AND n.id = nurse_offers.nurse_id AND n.status = 'approved'));
DROP POLICY IF EXISTS "Nurses can create offers" ON public.nurse_offers;
CREATE POLICY "Nurses can create offers" ON public.nurse_offers
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM public.nurses n
             WHERE n.user_id = (SELECT auth.uid()) AND n.id = nurse_offers.nurse_id AND n.status = 'approved')
    AND NOT EXISTS (SELECT 1 FROM public.emergency_nursing_requests r
                     WHERE r.id = nurse_offers.request_id AND r.patient_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS "Nurses can view their bookings" ON public.nurse_bookings;
CREATE POLICY "Nurses can view their bookings" ON public.nurse_bookings
  FOR SELECT TO authenticated USING (EXISTS (
    SELECT 1 FROM public.nurses n
     WHERE n.id = nurse_bookings.nurse_id AND n.user_id = (SELECT auth.uid()) AND n.status = 'approved'));
DROP POLICY IF EXISTS "Nurses can update their bookings" ON public.nurse_bookings;
CREATE POLICY "Nurses can update their bookings" ON public.nurse_bookings
  FOR UPDATE TO authenticated USING (EXISTS (
    SELECT 1 FROM public.nurses n
     WHERE n.id = nurse_bookings.nurse_id AND n.user_id = (SELECT auth.uid()) AND n.status = 'approved'));

-- ============ nurse private details ============
CREATE OR REPLACE FUNCTION public.my_related_nurse_ids()
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT b.nurse_id FROM public.nurse_bookings b WHERE b.patient_id = auth.uid()
  UNION
  SELECT r.accepted_nurse_id FROM public.emergency_nursing_requests r
   WHERE r.patient_id = auth.uid() AND r.accepted_nurse_id IS NOT NULL
  UNION
  SELECT o.nurse_id FROM public.nurse_offers o
    JOIN public.emergency_nursing_requests r ON r.id = o.request_id
   WHERE r.patient_id = auth.uid()
$$;
REVOKE EXECUTE ON FUNCTION public.my_related_nurse_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_related_nurse_ids() TO authenticated, service_role;

DROP POLICY IF EXISTS "Authenticated can view approved nurses" ON public.nurses;
CREATE POLICY "Patients can view nurses they booked" ON public.nurses
  FOR SELECT TO authenticated
  USING (status = 'approved' AND id IN (SELECT public.my_related_nurse_ids()));

-- ============ open forms ============
DROP POLICY IF EXISTS "Anyone can submit partner registration" ON public.partners;
CREATE POLICY "Anyone can submit partner registration" ON public.partners
  FOR INSERT TO anon, authenticated
  WITH CHECK (COALESCE(is_approved, false) = false AND COALESCE(display_order, 0) = 0
              AND char_length(company_name) BETWEEN 1 AND 200);

DROP POLICY IF EXISTS "Anyone can create surgery inquiries" ON public.surgery_inquiries;
CREATE POLICY "Anyone can create surgery inquiries" ON public.surgery_inquiries
  FOR INSERT TO anon, authenticated
  WITH CHECK (status = 'pending' AND admin_notes IS NULL
              AND char_length(name) BETWEEN 1 AND 150
              AND char_length(phone) BETWEEN 7 AND 25
              AND char_length(COALESCE(question, '')) <= 2000);

DROP POLICY IF EXISTS "Anyone can create booking inquiries" ON public.nurse_bookings;
CREATE POLICY "Anyone can create booking inquiries" ON public.nurse_bookings
  FOR INSERT TO anon, authenticated
  WITH CHECK ((patient_id IS NULL OR patient_id = (SELECT auth.uid()))
              AND status = 'pending' AND nurse_notes IS NULL
              AND confirmed_at IS NULL AND completed_at IS NULL AND cancelled_at IS NULL);

DROP POLICY IF EXISTS "Anyone can insert views" ON public.doctor_video_views;
CREATE POLICY "Anyone can insert views" ON public.doctor_video_views
  FOR INSERT TO anon, authenticated
  WITH CHECK ((user_id IS NULL OR user_id = (SELECT auth.uid()))
              AND EXISTS (SELECT 1 FROM public.doctor_profile_videos v
                           WHERE v.id = doctor_video_views.video_id AND v.is_active));

-- Notifications are written by database triggers only.
DROP POLICY IF EXISTS "System can insert notifications" ON public.user_notifications;

-- ============ read rules ============
DROP POLICY IF EXISTS "Anyone can view all reviews" ON public.reviews;
CREATE POLICY "Anyone can view approved reviews" ON public.reviews
  FOR SELECT TO anon, authenticated USING (status = 'approved');

DROP POLICY IF EXISTS "Anyone can view comments" ON public.health_post_comments;
CREATE POLICY "Anyone can view comments on published posts" ON public.health_post_comments
  FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.health_posts p
                  WHERE p.id = health_post_comments.post_id AND p.is_published));
CREATE POLICY "Users can view own comments" ON public.health_post_comments
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Anyone can view commission settings" ON public.commission_settings;
CREATE POLICY "Nurses can view commission settings" ON public.commission_settings
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.nurses n WHERE n.user_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS "Anyone can view presence" ON public.user_presence;
CREATE POLICY "Chat partners can view presence" ON public.user_presence
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id
         OR EXISTS (SELECT 1 FROM public.chat_rooms cr
                      JOIN public.doctors d ON d.id = cr.doctor_id
                     WHERE (cr.patient_id = (SELECT auth.uid()) AND d.user_id = user_presence.user_id)
                        OR (d.user_id = (SELECT auth.uid()) AND cr.patient_id = user_presence.user_id)));

-- ============ storage ============
DROP POLICY IF EXISTS "Store owners can view prescriptions for their orders" ON storage.objects;
DROP POLICY IF EXISTS "Pharmacy staff can view prescriptions for their orders" ON storage.objects;
CREATE POLICY "Approved stores can view prescriptions for their orders" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'medicine-prescriptions' AND EXISTS (
    SELECT 1 FROM public.medicine_orders mo
      JOIN public.medical_stores ms ON ms.id = mo.store_id
     WHERE ms.user_id = (SELECT auth.uid()) AND ms.status = 'approved' AND ms.is_active
       AND mo.prescription_url LIKE '%' || objects.name));

DROP POLICY IF EXISTS "Authenticated users can upload chat media" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload chat media" ON storage.objects;
DROP POLICY IF EXISTS "Users can manage own chat media" ON storage.objects;
DROP POLICY IF EXISTS "Public can view chat media" ON storage.objects;
DROP POLICY IF EXISTS "Users can view chat media in their rooms" ON storage.objects;
CREATE POLICY "Chat members can upload chat media" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'chat-media' AND owner_id = (SELECT auth.uid())::text AND EXISTS (
    SELECT 1 FROM public.chat_rooms cr
      JOIN public.doctors d ON d.id = cr.doctor_id
     WHERE cr.id::text = (storage.foldername(objects.name))[1]
       AND (cr.patient_id = (SELECT auth.uid()) OR d.user_id = (SELECT auth.uid()))));
CREATE POLICY "Chat members can view chat media" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'chat-media' AND EXISTS (
    SELECT 1 FROM public.chat_rooms cr
      JOIN public.doctors d ON d.id = cr.doctor_id
     WHERE cr.id::text = (storage.foldername(objects.name))[1]
       AND (cr.patient_id = (SELECT auth.uid()) OR d.user_id = (SELECT auth.uid()))));
CREATE POLICY "Users can delete chat media they uploaded" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'chat-media' AND owner_id = (SELECT auth.uid())::text);

DROP POLICY IF EXISTS "Authenticated users can upload doctor documents" ON storage.objects;
CREATE POLICY "Users can upload own doctor documents" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'doctor-documents' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
DROP POLICY IF EXISTS "Authenticated users can upload doctor photos" ON storage.objects;
CREATE POLICY "Users can upload own doctor photos" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'doctor-photos' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
DROP POLICY IF EXISTS "Authenticated users can upload pharmacy documents" ON storage.objects;
CREATE POLICY "Users can upload own pharmacy documents" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'pharmacy-documents' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
DROP POLICY IF EXISTS "Authenticated users can upload pharmacy images" ON storage.objects;
CREATE POLICY "Users can upload own pharmacy images" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'pharmacy-images' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
DROP POLICY IF EXISTS "Authenticated users can upload medicine prescriptions" ON storage.objects;
CREATE POLICY "Users can upload own medicine prescriptions" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'medicine-prescriptions' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

DROP POLICY IF EXISTS "Anyone can upload partner logos" ON storage.objects;
CREATE POLICY "Anyone can upload partner logo images" ON storage.objects
  FOR INSERT TO anon, authenticated
  WITH CHECK (bucket_id = 'partner-logos'
              AND lower(storage.extension(name)) IN ('png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'));