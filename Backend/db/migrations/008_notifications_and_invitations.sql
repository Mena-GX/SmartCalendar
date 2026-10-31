-- Migration: 008_notifications_and_invitations.sql
-- Description: Add push tokens, notification preferences, group invitations,
--              app invitations, and upgrade notifications table for push/email support.

-- -----------------------------------------------------------------------------
-- 1. Notification Types & Upgraded Notifications Table
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'notification_type') THEN
        CREATE TYPE notification_type AS ENUM (
            'group_event_added',
            'group_event_updated',
            'group_event_deleted',
            'friend_request_received',
            'friend_request_accepted',
            'group_invite_received',
            'general'
        );
    END IF;
END $$;

ALTER TABLE public.notifications
    ADD COLUMN IF NOT EXISTS type notification_type NOT NULL DEFAULT 'general',
    ADD COLUMN IF NOT EXISTS actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS group_id UUID REFERENCES public.groups(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS data JSONB DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS notifications_user_id_unread_idx
    ON public.notifications (user_id, is_read)
    WHERE is_read = false;

CREATE INDEX IF NOT EXISTS notifications_group_id_idx
    ON public.notifications (group_id)
    WHERE group_id IS NOT NULL;


-- -----------------------------------------------------------------------------
-- 2. Device Push Tokens Table (Expo Push Tokens)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.push_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    token TEXT NOT NULL,
    device_platform TEXT CHECK (device_platform IN ('ios', 'android', 'web')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT unique_user_push_token UNIQUE (user_id, token)
);

CREATE INDEX IF NOT EXISTS push_tokens_user_id_idx ON public.push_tokens (user_id);


-- -----------------------------------------------------------------------------
-- 3. Notification Preferences Table
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notification_preferences (
    user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
    push_enabled BOOLEAN NOT NULL DEFAULT true,
    email_enabled BOOLEAN NOT NULL DEFAULT true,
    notify_group_events BOOLEAN NOT NULL DEFAULT true,
    notify_friend_requests BOOLEAN NOT NULL DEFAULT true,
    notify_group_invites BOOLEAN NOT NULL DEFAULT true,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- -----------------------------------------------------------------------------
-- 4. Group Invitations Table
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'group_invite_status') THEN
        CREATE TYPE group_invite_status AS ENUM (
            'pending',
            'accepted',
            'rejected',
            'canceled'
        );
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.group_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    invited_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    invited_user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    invited_email TEXT,
    role member_roles NOT NULL DEFAULT 'member',
    status group_invite_status NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT check_group_invite_target CHECK (invited_user_id IS NOT NULL OR invited_email IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS unique_active_group_invite_user
    ON public.group_invitations (group_id, invited_user_id)
    WHERE status = 'pending' AND invited_user_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS unique_active_group_invite_email
    ON public.group_invitations (group_id, lower(invited_email))
    WHERE status = 'pending' AND invited_email IS NOT NULL;

CREATE INDEX IF NOT EXISTS group_invitations_invited_user_id_idx
    ON public.group_invitations (invited_user_id);


-- -----------------------------------------------------------------------------
-- 5. App Invitations Table (Non-user email onboarding)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.app_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    inviter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    group_id UUID REFERENCES public.groups(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'expired')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS app_invitations_email_idx ON public.app_invitations (lower(email));


-- -----------------------------------------------------------------------------
-- 6. Row Level Security & Policies
-- -----------------------------------------------------------------------------
ALTER TABLE public.push_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_invitations ENABLE ROW LEVEL SECURITY;

-- push_tokens policies
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'push_tokens' AND policyname = 'Users can manage their own push tokens') THEN
        CREATE POLICY "Users can manage their own push tokens"
        ON public.push_tokens FOR ALL TO authenticated
        USING (user_id = (SELECT auth.uid()))
        WITH CHECK (user_id = (SELECT auth.uid()));
    END IF;
END $$;

-- notification_preferences policies
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'notification_preferences' AND policyname = 'Users can view their own notification preferences') THEN
        CREATE POLICY "Users can view their own notification preferences"
        ON public.notification_preferences FOR SELECT TO authenticated
        USING (user_id = (SELECT auth.uid()));
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'notification_preferences' AND policyname = 'Users can update their own notification preferences') THEN
        CREATE POLICY "Users can update their own notification preferences"
        ON public.notification_preferences FOR ALL TO authenticated
        USING (user_id = (SELECT auth.uid()))
        WITH CHECK (user_id = (SELECT auth.uid()));
    END IF;
END $$;

-- group_invitations policies
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'group_invitations' AND policyname = 'Users can view invitations they received or sent') THEN
        CREATE POLICY "Users can view invitations they received or sent"
        ON public.group_invitations FOR SELECT TO authenticated
        USING (
            invited_user_id = (SELECT auth.uid())
            OR invited_by = (SELECT auth.uid())
            OR public.is_group_admin(group_id)
        );
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'group_invitations' AND policyname = 'Admins and members can create group invitations') THEN
        CREATE POLICY "Admins and members can create group invitations"
        ON public.group_invitations FOR INSERT TO authenticated
        WITH CHECK (
            invited_by = (SELECT auth.uid())
            AND public.is_group_member(group_id)
        );
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'group_invitations' AND policyname = 'Invitees can respond or admins can update invitations') THEN
        CREATE POLICY "Invitees can respond or admins can update invitations"
        ON public.group_invitations FOR UPDATE TO authenticated
        USING (
            invited_user_id = (SELECT auth.uid())
            OR public.is_group_admin(group_id)
        )
        WITH CHECK (
            invited_user_id = (SELECT auth.uid())
            OR public.is_group_admin(group_id)
        );
    END IF;
END $$;

-- app_invitations policies
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'app_invitations' AND policyname = 'Users can view their sent app invitations') THEN
        CREATE POLICY "Users can view their sent app invitations"
        ON public.app_invitations FOR SELECT TO authenticated
        USING (inviter_id = (SELECT auth.uid()));
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'app_invitations' AND policyname = 'Users can create app invitations') THEN
        CREATE POLICY "Users can create app invitations"
        ON public.app_invitations FOR INSERT TO authenticated
        WITH CHECK (inviter_id = (SELECT auth.uid()));
    END IF;
END $$;
