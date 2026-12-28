CREATE TABLE public.lab_partner_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  firebase_uid text NOT NULL,
  email text,
  applicant_name text NOT NULL,
  phone text NOT NULL,
  designation text,
  kind text NOT NULL CHECK (kind IN ('existing', 'new')),
  lab_id uuid REFERENCES public.labs(id) ON DELETE SET NULL,
  lab_name text NOT NULL,
  city text NOT NULL,
  address text,
  patient_discount_percentage integer NOT NULL DEFAULT 0 CHECK (patient_discount_percentage BETWEEN 0 AND 90),
  share_percentage numeric NOT NULL DEFAULT 0 CHECK (share_percentage BETWEEN 0 AND 90),
  mou_signed_name text NOT NULL,
  mou_accepted_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_notes text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON public.lab_partner_applications TO service_role;
ALTER TABLE public.lab_partner_applications ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX lab_partner_one_open_per_account
  ON public.lab_partner_applications (firebase_uid) WHERE status IN ('pending', 'approved');
CREATE UNIQUE INDEX lab_partner_one_owner_per_lab
  ON public.lab_partner_applications (lab_id) WHERE status = 'approved' AND lab_id IS NOT NULL;
CREATE INDEX lab_partner_applications_created_idx ON public.lab_partner_applications (created_at DESC);
CREATE INDEX lab_partner_applications_lab_idx ON public.lab_partner_applications (lab_id);

CREATE TRIGGER lab_partner_applications_updated_at
  BEFORE UPDATE ON public.lab_partner_applications
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();