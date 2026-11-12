-- Migration: 012_fix_invitations_and_preferences_columns.sql
-- Description: Add missing ENUM values and columns to event_invitations, app_invitations, and notification_preferences

-- 1. Add missing enum values
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'event_invite_received';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'event_invite_accepted';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'event_invite_rejected';
ALTER TYPE public.event_invite_status ADD VALUE IF NOT EXISTS 'canceled';

-- 2. Upgrade public.event_invitations
ALTER TABLE public.event_invitations
    ADD COLUMN IF NOT EXISTS invited_by UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS invited_email TEXT,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Allow invited_user_id to be NULL when inviting non-registered users by email
ALTER TABLE public.event_invitations
    ALTER COLUMN invited_user_id DROP NOT NULL;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'check_event_invite_target') THEN
        ALTER TABLE public.event_invitations
            ADD CONSTRAINT check_event_invite_target
            CHECK (invited_user_id IS NOT NULL OR invited_email IS NOT NULL);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS event_invitations_invited_email_idx
    ON public.event_invitations (lower(invited_email))
    WHERE invited_email IS NOT NULL;

-- 3. Upgrade public.app_invitations
ALTER TABLE public.app_invitations
    ADD COLUMN IF NOT EXISTS event_id UUID REFERENCES public.events(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS app_invitations_event_id_idx
    ON public.app_invitations (event_id)
    WHERE event_id IS NOT NULL;

-- 4. Upgrade public.notification_preferences
ALTER TABLE public.notification_preferences
    ADD COLUMN IF NOT EXISTS notify_event_invites BOOLEAN NOT NULL DEFAULT true;
