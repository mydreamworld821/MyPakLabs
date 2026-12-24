CREATE OR REPLACE FUNCTION public.add_nurse_visit_earnings(
  p_nurse_id uuid, p_booking_type text, p_booking_id uuid, p_patient_id text DEFAULT NULL, p_amount numeric DEFAULT NULL)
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
  v_nurse_user UUID;
  v_fee NUMERIC;
  v_amount NUMERIC;
BEGIN
  -- Only the backend may call this; it has already confirmed the completed visit in Firebase.
  IF COALESCE(auth.role(), '') IN ('anon', 'authenticated') THEN
    RAISE EXCEPTION 'Not allowed.' USING ERRCODE = '42501';
  END IF;
  IF p_booking_type IS NULL OR p_booking_type = 'emergency' THEN
    RAISE EXCEPTION 'Unsupported booking type.' USING ERRCODE = '22023';
  END IF;

  SELECT user_id, COALESCE(per_visit_fee, 500) INTO v_nurse_user, v_fee FROM nurses WHERE id = p_nurse_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nurse not found.' USING ERRCODE = '42501';
  END IF;
  v_amount := COALESCE(p_amount, v_fee);
  IF v_amount IS NULL OR v_amount <= 0 OR v_amount > 1000000 THEN
    RAISE EXCEPTION 'Invalid visit amount.' USING ERRCODE = '22023';
  END IF;
  IF p_patient_id IS NOT NULL AND p_patient_id = v_nurse_user::text THEN
    RAISE EXCEPTION 'A nurse cannot earn from their own booking.' USING ERRCODE = '42501';
  END IF;

  -- Each visit is credited once.
  PERFORM pg_advisory_xact_lock(hashtext(p_booking_type || ':' || p_booking_id::text));
  IF EXISTS (SELECT 1 FROM nurse_wallet_transactions WHERE booking_id = p_booking_id AND booking_type <> 'emergency') THEN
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

REVOKE ALL ON FUNCTION public.add_nurse_visit_earnings(uuid, text, uuid, text, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.add_nurse_visit_earnings(uuid, text, uuid, text, numeric) TO service_role;