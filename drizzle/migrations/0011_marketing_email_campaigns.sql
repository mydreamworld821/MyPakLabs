CREATE TABLE public.marketing_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  sender_name text NOT NULL DEFAULT 'MyPakLabs',
  reply_to text NOT NULL DEFAULT 'support@mypaklabs.com',
  footer text NOT NULL DEFAULT 'Trusted Healthcare – Book with Confidence.',
  default_banner text,
  button_color text NOT NULL DEFAULT '#00b4d8',
  website_link text NOT NULL DEFAULT 'https://www.mypaklabs.com',
  app_link text NOT NULL DEFAULT 'https://www.mypaklabs.com/download',
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.marketing_settings TO service_role;
ALTER TABLE public.marketing_settings ENABLE ROW LEVEL SECURITY;
INSERT INTO public.marketing_settings DEFAULT VALUES;

CREATE TABLE public.marketing_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  type text NOT NULL DEFAULT 'General Promotion',
  template text,
  subject text NOT NULL DEFAULT '',
  preview_text text NOT NULL DEFAULT '',
  sender_name text NOT NULL DEFAULT '',
  reply_to text NOT NULL DEFAULT '',
  audience jsonb NOT NULL DEFAULT '{}'::jsonb,
  design jsonb NOT NULL DEFAULT '{}'::jsonb,
  link jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sending','scheduled','sent','cancelled')),
  scheduled_at timestamptz,
  sent_at timestamptz,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX marketing_campaigns_created_idx ON public.marketing_campaigns (created_at DESC, id);
GRANT ALL ON public.marketing_campaigns TO service_role;
ALTER TABLE public.marketing_campaigns ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.marketing_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.marketing_campaigns(id) ON DELETE CASCADE,
  uid text,
  email text NOT NULL,
  name text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT 'customer',
  lab_name text NOT NULL DEFAULT '',
  registered_at timestamptz,
  token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sending','sent','failed','cancelled')),
  delivery text,
  error text,
  provider_message_id text,
  attempts integer NOT NULL DEFAULT 0,
  claimed_at timestamptz,
  sent_at timestamptz,
  opened_at timestamptz,
  clicked_at timestamptz,
  clicks integer NOT NULL DEFAULT 0,
  banner_clicks integer NOT NULL DEFAULT 0,
  unsubscribed_at timestamptz,
  UNIQUE (campaign_id, email)
);
CREATE INDEX marketing_recipients_status_idx ON public.marketing_recipients (campaign_id, status);
CREATE INDEX marketing_recipients_email_idx ON public.marketing_recipients (email);
GRANT ALL ON public.marketing_recipients TO service_role;
ALTER TABLE public.marketing_recipients ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.marketing_unsubscribes (
  email text PRIMARY KEY,
  uid text,
  campaign_id uuid REFERENCES public.marketing_campaigns(id) ON DELETE SET NULL,
  reason text NOT NULL DEFAULT 'unsubscribed' CHECK (reason IN ('unsubscribed','bounced','complained','admin')),
  status text NOT NULL DEFAULT 'unsubscribed' CHECK (status IN ('unsubscribed','subscribed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX marketing_unsubscribes_campaign_idx ON public.marketing_unsubscribes (campaign_id);
GRANT ALL ON public.marketing_unsubscribes TO service_role;
ALTER TABLE public.marketing_unsubscribes ENABLE ROW LEVEL SECURITY;

-- Totals per campaign, counted in the database over every recipient.
CREATE FUNCTION public.marketing_campaign_stats()
RETURNS TABLE (campaign_id uuid, recipients bigint, sent bigint, failed bigint, pending bigint, cancelled bigint,
  delivered bigint, bounced bigint, opened bigint, clicked bigint, clicks bigint, banner_clicks bigint, unsubscribed bigint)
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT r.campaign_id,
    count(*),
    count(*) FILTER (WHERE r.status = 'sent'),
    count(*) FILTER (WHERE r.status = 'failed'),
    count(*) FILTER (WHERE r.status IN ('pending','sending')),
    count(*) FILTER (WHERE r.status = 'cancelled'),
    count(*) FILTER (WHERE r.delivery = 'delivered' OR r.opened_at IS NOT NULL OR r.clicked_at IS NOT NULL),
    count(*) FILTER (WHERE r.delivery IN ('bounced','complained')),
    count(*) FILTER (WHERE r.opened_at IS NOT NULL OR r.clicked_at IS NOT NULL),
    count(*) FILTER (WHERE r.clicked_at IS NOT NULL),
    coalesce(sum(r.clicks), 0)::bigint,
    coalesce(sum(r.banner_clicks), 0)::bigint,
    count(*) FILTER (WHERE r.unsubscribed_at IS NOT NULL)
  FROM public.marketing_recipients r GROUP BY r.campaign_id
$$;
REVOKE ALL ON FUNCTION public.marketing_campaign_stats() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.marketing_campaign_stats() TO service_role;

-- Records an open or a click from the private link in one person's email and returns where the button leads.
CREATE FUNCTION public.marketing_track(p_token uuid, p_kind text)
RETURNS text LANGUAGE plpgsql SET search_path = public AS $$
DECLARE target text;
BEGIN
  UPDATE public.marketing_recipients r SET
    opened_at = coalesce(r.opened_at, now()),
    clicked_at = CASE WHEN p_kind IN ('click','banner') THEN coalesce(r.clicked_at, now()) ELSE r.clicked_at END,
    clicks = r.clicks + CASE WHEN p_kind = 'click' THEN 1 ELSE 0 END,
    banner_clicks = r.banner_clicks + CASE WHEN p_kind = 'banner' THEN 1 ELSE 0 END
  FROM public.marketing_campaigns c
  WHERE r.token = p_token AND c.id = r.campaign_id
  RETURNING c.link->>'url' INTO target;
  RETURN target;
END $$;
REVOKE ALL ON FUNCTION public.marketing_track(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.marketing_track(uuid, text) TO service_role;