ALTER TABLE public.labs
  ADD COLUMN IF NOT EXISTS home_collection_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS home_collection_charge numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS home_collection_days text[] NOT NULL DEFAULT ARRAY['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']::text[],
  ADD COLUMN IF NOT EXISTS home_collection_start text NOT NULL DEFAULT '09:00',
  ADD COLUMN IF NOT EXISTS home_collection_end text NOT NULL DEFAULT '17:00',
  ADD COLUMN IF NOT EXISTS home_collection_slot_minutes integer NOT NULL DEFAULT 60;