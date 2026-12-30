CREATE TABLE public.booking_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token text NOT NULL UNIQUE,
  purpose text NOT NULL CHECK (purpose IN ('slip', 'confirm')),
  booking_table text NOT NULL,
  booking_id text NOT NULL,
  booking_ids text[] NOT NULL,
  snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  patient_email text,
  used_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (booking_table, booking_id, purpose)
);
REVOKE ALL ON public.booking_links FROM anon, authenticated;
GRANT ALL ON public.booking_links TO service_role;
ALTER TABLE public.booking_links ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.booking_links IS 'Private links emailed with a booking: the slip page and the provider''s confirm button. Backend only.';