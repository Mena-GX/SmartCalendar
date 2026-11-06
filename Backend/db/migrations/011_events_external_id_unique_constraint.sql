-- Migration 011: Fix unique constraint for calendar event upserts (on_conflict="calendar_id,external_id")
--
-- Root Cause:
-- Migration 002 created a partial unique index:
--   CREATE UNIQUE INDEX events_calendar_external_id_idx ON public.events (calendar_id, external_id) WHERE external_id IS NOT NULL;
-- When importing or syncing feeds, PostgREST translates upsert(on_conflict="calendar_id,external_id") into:
--   INSERT ... ON CONFLICT (calendar_id, external_id) DO UPDATE ...
-- PostgreSQL requires the conflict target to match an index with the exact same predicate.
-- Because PostgREST does not add "WHERE external_id IS NOT NULL", PostgreSQL rejects the query with:
--   "there is no unique or exclusion constraint matching the ON CONFLICT specification" (SQLSTATE 42P10).
--
-- Solution:
-- Replace the partial index with a standard UNIQUE constraint on (calendar_id, external_id).
-- In PostgreSQL, standard UNIQUE constraints treat NULL values as distinct, so regular manual events
-- with external_id IS NULL will never conflict with each other.

-- 1. Drop the partial index if present
DROP INDEX IF EXISTS public.events_calendar_external_id_idx;

-- 2. Drop existing constraint if it already exists (idempotency)
ALTER TABLE public.events
    DROP CONSTRAINT IF EXISTS events_calendar_external_id_key;

-- 3. Add table-level UNIQUE constraint on (calendar_id, external_id)
ALTER TABLE public.events
    ADD CONSTRAINT events_calendar_external_id_key
    UNIQUE (calendar_id, external_id);
