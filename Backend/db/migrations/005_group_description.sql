-- run once on an existing database created from the old schema.sql

ALTER TABLE public.groups ADD COLUMN IF NOT EXISTS description TEXT;
