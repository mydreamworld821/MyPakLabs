ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;
ALTER TABLE public.nurses ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

CREATE OR REPLACE VIEW public.public_nurses AS
 SELECT id, user_id, full_name, photo_url, city, gender, experience_years, qualification, institute_name,
    services_offered, certifications, languages_spoken, rating, review_count, is_featured, featured_order,
    emergency_available, home_visit_radius, monthly_package_fee, per_hour_fee, per_visit_fee, fee_negotiable,
    available_days, available_shifts, status, created_at, weekly_availability, slot_minutes, leave_days,
    firebase_uid, is_active
   FROM public.nurses
  WHERE (status = ANY (ARRAY['approved'::text, 'suspended'::text]));

CREATE OR REPLACE FUNCTION public.guard_provider_review_fields()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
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
    NEW.is_active := true;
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
    NEW.is_active := OLD.is_active;
  END IF;
  RETURN NEW;
END $function$;