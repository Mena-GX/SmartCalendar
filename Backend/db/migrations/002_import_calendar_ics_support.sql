-- Migration: Add support for importing and syncing iCalendar (.ics / webcal) feeds
-- Strategy 1: Apple & Google Calendar iCal/Webcal Import

-- 1. Add sync metadata columns to public.calendars
ALTER TABLE public.calendars
    ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'local'
        CHECK (source IN ('local', 'ics_feed', 'google', 'apple')),
    ADD COLUMN IF NOT EXISTS sync_url TEXT,
    ADD COLUMN IF NOT EXISTS last_synced_at TIMESTAMPTZ;

-- 2. Add external_id to public.events to prevent duplicate entries on re-syncing
ALTER TABLE public.events
    ADD COLUMN IF NOT EXISTS external_id TEXT;

-- 3. Unique index for idempotent upserts (on_conflict="calendar_id,external_id")
CREATE UNIQUE INDEX IF NOT EXISTS events_calendar_external_id_idx
    ON public.events (calendar_id, external_id)
    WHERE external_id IS NOT NULL;
