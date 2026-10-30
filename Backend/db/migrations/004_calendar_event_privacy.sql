-- Migration: 004_calendar_event_privacy.sql
-- Description: Adds privacy options and event category support
--   - privacy_level enum: ('details', 'category', 'busy', 'private')
--   - calendars.default_privacy: default privacy tier for events in the calendar
--   - events.category: category/type of the event (e.g., Work, Class, Meeting)
--   - events.privacy_level: per-event privacy level override (NULL = inherit calendar default)

-- 1. Create privacy_level enum if not exists
DO $$ BEGIN
    CREATE TYPE public.privacy_level AS ENUM (
        'details',
        'category',
        'busy',
        'private'
    );
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- 2. Add default_privacy to public.calendars
ALTER TABLE public.calendars
    ADD COLUMN IF NOT EXISTS default_privacy public.privacy_level NOT NULL DEFAULT 'busy';

-- 3. Add category and privacy_level override to public.events
ALTER TABLE public.events
    ADD COLUMN IF NOT EXISTS category TEXT,
    ADD COLUMN IF NOT EXISTS privacy_level public.privacy_level DEFAULT NULL;

-- 4. Create indexes for performance
CREATE INDEX IF NOT EXISTS events_privacy_level_idx
    ON public.events (privacy_level)
    WHERE privacy_level IS NOT NULL;

CREATE INDEX IF NOT EXISTS events_category_idx
    ON public.events (category)
    WHERE category IS NOT NULL;
