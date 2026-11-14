-- Migration: 013_event_recurrence_support.sql
-- Description: Add recurrence and repeating series columns and indexes to public.events

-- 1. Add recurrence columns to public.events
ALTER TABLE public.events
    ADD COLUMN IF NOT EXISTS recurrence_id TEXT,
    ADD COLUMN IF NOT EXISTS recurrence_index INTEGER,
    ADD COLUMN IF NOT EXISTS repeat_mode TEXT NOT NULL DEFAULT 'none',
    ADD COLUMN IF NOT EXISTS recurrence_settings JSONB,
    ADD COLUMN IF NOT EXISTS recurrence_start_date DATE;

-- 2. Create index for series lookup and batch operations
CREATE INDEX IF NOT EXISTS idx_events_recurrence_id
    ON public.events (recurrence_id)
    WHERE recurrence_id IS NOT NULL;

-- 3. Create composite index for ordered series operations (e.g. "this and following" updates/deletions)
CREATE INDEX IF NOT EXISTS idx_events_recurrence_series_order
    ON public.events (recurrence_id, start_time)
    WHERE recurrence_id IS NOT NULL;
