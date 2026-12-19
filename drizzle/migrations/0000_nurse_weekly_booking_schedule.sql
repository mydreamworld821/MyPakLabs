ALTER TABLE public.nurses
  ADD COLUMN weekly_availability jsonb NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.nurses.weekly_availability IS
  'Weekly local-time appointment windows managed by the nurse; JSON object keyed by weekday.';

CREATE OR REPLACE VIEW public.public_nurses AS
 SELECT id,
    user_id,
    full_name,
    photo_url,
    city,
    gender,
    experience_years,
    qualification,
    institute_name,
    services_offered,
    certifications,
    languages_spoken,
    rating,
    review_count,
    is_featured,
    featured_order,
    emergency_available,
    home_visit_radius,
    monthly_package_fee,
    per_hour_fee,
    per_visit_fee,
    fee_negotiable,
    available_days,
    available_shifts,
    status,
    created_at,
    weekly_availability
   FROM public.nurses
  WHERE status = ANY (ARRAY['approved'::text, 'suspended'::text]);

CREATE UNIQUE INDEX nurse_bookings_unique_active_slot
  ON public.nurse_bookings (nurse_id, preferred_date, preferred_time)
  WHERE status IN ('pending', 'confirmed');

CREATE OR REPLACE FUNCTION public.validate_nurse_booking_schedule()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  schedule jsonb;
  day_name text;
  day_window jsonb;
  requested_time time;
  schedule_start time;
  schedule_end time;
  nurse_status text;
BEGIN
  SELECT n.weekly_availability, n.status
    INTO schedule, nurse_status
    FROM public.nurses AS n
   WHERE n.id = NEW.nurse_id;

  IF NOT FOUND OR nurse_status <> 'approved' THEN
    RAISE EXCEPTION 'This nurse is not currently accepting bookings.' USING ERRCODE = '23514';
  END IF;

  day_name := CASE EXTRACT(ISODOW FROM NEW.preferred_date)::integer
    WHEN 1 THEN 'Monday'
    WHEN 2 THEN 'Tuesday'
    WHEN 3 THEN 'Wednesday'
    WHEN 4 THEN 'Thursday'
    WHEN 5 THEN 'Friday'
    WHEN 6 THEN 'Saturday'
    ELSE 'Sunday'
  END;

  day_window := schedule -> day_name;
  IF day_window IS NULL OR COALESCE((day_window ->> 'enabled')::boolean, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'The nurse is not available on the selected day.' USING ERRCODE = '23514';
  END IF;

  IF NEW.preferred_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' THEN
    RAISE EXCEPTION 'Choose a valid available time.' USING ERRCODE = '23514';
  END IF;

  requested_time := NEW.preferred_time::time;
  schedule_start := (day_window ->> 'start_time')::time;
  schedule_end := (day_window ->> 'end_time')::time;

  IF schedule_start IS NULL OR schedule_end IS NULL OR schedule_start >= schedule_end THEN
    RAISE EXCEPTION 'The nurse has not configured valid hours for this day.' USING ERRCODE = '23514';
  END IF;

  IF requested_time < schedule_start OR requested_time >= schedule_end THEN
    RAISE EXCEPTION 'Choose a time within the nurse’s published hours.' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER validate_nurse_booking_schedule_before_write
  BEFORE INSERT OR UPDATE OF nurse_id, preferred_date, preferred_time
  ON public.nurse_bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_nurse_booking_schedule();

CREATE OR REPLACE FUNCTION public.get_nurse_booked_times(p_nurse_id uuid, p_date date)
RETURNS TABLE(preferred_time text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT b.preferred_time
    FROM public.nurse_bookings AS b
    JOIN public.nurses AS n ON n.id = b.nurse_id
   WHERE b.nurse_id = p_nurse_id
     AND b.preferred_date = p_date
     AND b.status IN ('pending', 'confirmed')
     AND n.status = 'approved';
$$;

REVOKE ALL ON FUNCTION public.get_nurse_booked_times(uuid, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_nurse_booked_times(uuid, date) TO anon, authenticated;