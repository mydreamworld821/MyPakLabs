ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS firebase_uid text;
ALTER TABLE public.nurses ADD COLUMN IF NOT EXISTS firebase_uid text;
ALTER TABLE public.medical_stores ADD COLUMN IF NOT EXISTS firebase_uid text;

ALTER TABLE public.doctors DISABLE TRIGGER USER;
ALTER TABLE public.nurses DISABLE TRIGGER USER;
ALTER TABLE public.medical_stores DISABLE TRIGGER USER;
UPDATE public.doctors SET firebase_uid = user_id::text WHERE firebase_uid IS NULL AND user_id IS NOT NULL;
UPDATE public.nurses SET firebase_uid = user_id::text WHERE firebase_uid IS NULL AND user_id IS NOT NULL;
UPDATE public.medical_stores SET firebase_uid = user_id::text WHERE firebase_uid IS NULL AND user_id IS NOT NULL;
ALTER TABLE public.doctors ENABLE TRIGGER USER;
ALTER TABLE public.nurses ENABLE TRIGGER USER;
ALTER TABLE public.medical_stores ENABLE TRIGGER USER;

CREATE UNIQUE INDEX IF NOT EXISTS doctors_firebase_uid_key ON public.doctors (firebase_uid) WHERE firebase_uid IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS nurses_firebase_uid_key ON public.nurses (firebase_uid) WHERE firebase_uid IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS medical_stores_firebase_uid_key ON public.medical_stores (firebase_uid) WHERE firebase_uid IS NOT NULL;

CREATE OR REPLACE FUNCTION public.guard_provider_review_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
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
    NEW.firebase_uid := NEW.user_id::text;
  ELSE
    IF NOT (OLD.status = 'rejected' AND NEW.status = 'pending') THEN
      NEW.status := OLD.status;
    END IF;
    NEW.user_id := OLD.user_id;
    NEW.firebase_uid := OLD.firebase_uid;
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

CREATE OR REPLACE VIEW public.public_nurses AS
 SELECT id, user_id, full_name, photo_url, city, gender, experience_years, qualification, institute_name,
    services_offered, certifications, languages_spoken, rating, review_count, is_featured, featured_order,
    emergency_available, home_visit_radius, monthly_package_fee, per_hour_fee, per_visit_fee, fee_negotiable,
    available_days, available_shifts, status, created_at, weekly_availability, slot_minutes, leave_days,
    firebase_uid
   FROM public.nurses
  WHERE (status = ANY (ARRAY['approved'::text, 'suspended'::text]));