ALTER TABLE public.nurses
  ADD COLUMN IF NOT EXISTS slot_minutes integer NOT NULL DEFAULT 60,
  ADD COLUMN IF NOT EXISTS leave_days jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.nurses
  ADD CONSTRAINT nurses_slot_minutes_allowed CHECK (slot_minutes IN (30, 45, 60));

CREATE OR REPLACE VIEW public.public_nurses AS
 SELECT id, user_id, full_name, photo_url, city, gender, experience_years, qualification, institute_name,
    services_offered, certifications, languages_spoken, rating, review_count, is_featured, featured_order,
    emergency_available, home_visit_radius, monthly_package_fee, per_hour_fee, per_visit_fee, fee_negotiable,
    available_days, available_shifts, status, created_at, weekly_availability,
    slot_minutes, leave_days
   FROM public.nurses
  WHERE status = ANY (ARRAY['approved'::text, 'suspended'::text]);