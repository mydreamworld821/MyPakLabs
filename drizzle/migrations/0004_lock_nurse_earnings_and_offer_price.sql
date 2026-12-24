CREATE OR REPLACE FUNCTION public.add_nurse_earnings(p_nurse_id uuid, p_booking_type text, p_booking_id uuid, p_amount numeric)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_wallet_id UUID;
  v_commission_rate NUMERIC;
  v_commission_amount NUMERIC;
  v_net_amount NUMERIC;
  v_uid UUID := auth.uid();
  v_nurse_user UUID;
  v_fee INTEGER;
  v_patient UUID;
  v_amount NUMERIC;
BEGIN
  -- Only staff and the backend may record earnings; a nurse can never credit their own wallet.
  IF COALESCE(auth.role(), '') IN ('anon', 'authenticated')
     AND NOT (v_uid IS NOT NULL AND (public.has_role(v_uid, 'admin') OR public.has_role(v_uid, 'moderator'))) THEN
    RAISE EXCEPTION 'Not allowed.' USING ERRCODE = '42501';
  END IF;

  SELECT user_id, per_visit_fee INTO v_nurse_user, v_fee FROM nurses WHERE id = p_nurse_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nurse not found.' USING ERRCODE = '42501';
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

REVOKE EXECUTE ON FUNCTION public.add_nurse_earnings(uuid, text, uuid, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.add_nurse_earnings(uuid, text, uuid, numeric) TO service_role;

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

  -- Only the patient who asked for help can accept an offer.
  IF NEW.status = 'accepted' AND OLD.status IS DISTINCT FROM 'accepted' AND NOT v_is_patient THEN
    RAISE EXCEPTION 'Only the patient can accept an offer.' USING ERRCODE = '42501';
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

DROP TRIGGER IF EXISTS guard_nurse_offer_writes ON public.nurse_offers;
CREATE TRIGGER guard_nurse_offer_writes
  BEFORE UPDATE ON public.nurse_offers
  FOR EACH ROW EXECUTE FUNCTION public.guard_nurse_offer_writes();