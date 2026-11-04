-- Migration: 008_notifications_and_invitations.sql
-- Description: Add push tokens, notification preferences, group invitations,
--              event invitations, app invitations, and upgrade notifications table
--              for push/email support.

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
            'event_invite_received',
            'event_invite_accepted',
            'event_invite_rejected',
            'general'
        );
    ELSE
        IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumtypid = 'notification_type'::regtype AND enumlabel = 'event_invite_received') THEN
            ALTER TYPE notification_type ADD VALUE 'event_invite_received';
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumtypid = 'notification_type'::regtype AND enumlabel = 'event_invite_accepted') THEN
            ALTER TYPE notification_type ADD VALUE 'event_invite_accepted';
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumtypid = 'notification_type'::regtype AND enumlabel = 'event_invite_rejected') THEN
            ALTER TYPE notification_type ADD VALUE 'event_invite_rejected';
        END IF;
    END IF;
END $$;

ALTER TABLE public.notifications
    ADD COLUMN IF NOT EXISTS type notification_type NOT NULL DEFAULT 'general',
    ADD COLUMN IF NOT EXISTS actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS group_id UUID REFERENCES public.groups(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS event_id UUID REFERENCES public.events(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS data JSONB DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS notifications_user_id_unread_idx
    ON public.notifications (user_id, is_read)
    WHERE is_read = false;

CREATE INDEX IF NOT EXISTS notifications_group_id_idx
    ON public.notifications (group_id)
    WHERE group_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS notifications_event_id_idx
    ON public.notifications (event_id)
    WHERE event_id IS NOT NULL;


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
    notify_event_invites BOOLEAN NOT NULL DEFAULT true,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Ensure notify_event_invites column exists if table was already created
ALTER TABLE public.notification_preferences
    ADD COLUMN IF NOT EXISTS notify_event_invites BOOLEAN NOT NULL DEFAULT true;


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

CREATE INDEX IF NOT EXISTS group_invitations_invited_by_idx
    ON public.group_invitations (invited_by);

CREATE INDEX IF NOT EXISTS group_invitations_status_idx
    ON public.group_invitations (status);


-- -----------------------------------------------------------------------------
-- 5. Event Invitations Table
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'event_invite_status') THEN
        CREATE TYPE event_invite_status AS ENUM (
            'pending',
            'accepted',
            'rejected',
            'canceled'
        );
    ELSE
        IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumtypid = 'event_invite_status'::regtype AND enumlabel = 'canceled') THEN
            ALTER TYPE event_invite_status ADD VALUE 'canceled';
        END IF;
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.event_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    invited_by UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    invited_user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    invited_email TEXT,
    status event_invite_status NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT check_event_invite_target CHECK (invited_user_id IS NOT NULL OR invited_email IS NOT NULL)
);

-- Upgrade existing event_invitations table if it was created in an earlier migration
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

-- Indexes for event_invitations
CREATE INDEX IF NOT EXISTS event_invitations_event_id_idx
    ON public.event_invitations (event_id);

CREATE INDEX IF NOT EXISTS event_invitations_invited_user_id_idx
    ON public.event_invitations (invited_user_id);

CREATE INDEX IF NOT EXISTS event_invitations_invited_by_idx
    ON public.event_invitations (invited_by);

CREATE INDEX IF NOT EXISTS event_invitations_invited_email_idx
    ON public.event_invitations (lower(invited_email))
    WHERE invited_email IS NOT NULL;

CREATE INDEX IF NOT EXISTS event_invitations_status_idx
    ON public.event_invitations (status);

CREATE UNIQUE INDEX IF NOT EXISTS unique_active_event_invite_user
    ON public.event_invitations (event_id, invited_user_id)
    WHERE status = 'pending' AND invited_user_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS unique_active_event_invite_email
    ON public.event_invitations (event_id, lower(invited_email))
    WHERE status = 'pending' AND invited_email IS NOT NULL;


-- -----------------------------------------------------------------------------
-- 6. App Invitations Table (Non-user email onboarding)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.app_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    inviter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    group_id UUID REFERENCES public.groups(id) ON DELETE SET NULL,
    event_id UUID REFERENCES public.events(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'expired')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Upgrade existing app_invitations table if needed
ALTER TABLE public.app_invitations
    ADD COLUMN IF NOT EXISTS event_id UUID REFERENCES public.events(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS app_invitations_email_idx ON public.app_invitations (lower(email));

CREATE INDEX IF NOT EXISTS app_invitations_event_id_idx
    ON public.app_invitations (event_id)
    WHERE event_id IS NOT NULL;


-- -----------------------------------------------------------------------------
-- 7. Helper Security Functions
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.can_manage_event(_event_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.events e
        JOIN public.calendars c ON c.id = e.calendar_id
        WHERE e.id = _event_id
          AND (
              c.user_id = (SELECT auth.uid())
              OR (c.group_id IS NOT NULL AND EXISTS (
                  SELECT 1 FROM public.group_members gm
                  WHERE gm.group_id = c.group_id
                    AND gm.user_id = (SELECT auth.uid())
              ))
          )
    );
$$;


-- -----------------------------------------------------------------------------
-- 8. Row Level Security & Policies
-- -----------------------------------------------------------------------------
ALTER TABLE public.push_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_invitations ENABLE ROW LEVEL SECURITY;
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

-- event_invitations policies
DO $$
BEGIN
    DROP POLICY IF EXISTS "Users can view received invites or organizers can view sent invites" ON public.event_invitations;
    DROP POLICY IF EXISTS "Users can view event invitations they received or sent" ON public.event_invitations;
    CREATE POLICY "Users can view event invitations they received or sent"
    ON public.event_invitations FOR SELECT TO authenticated
    USING (
        invited_user_id = (SELECT auth.uid())
        OR invited_by = (SELECT auth.uid())
        OR public.can_manage_event(event_id)
    );

    DROP POLICY IF EXISTS "Event organizers can create invitations" ON public.event_invitations;
    DROP POLICY IF EXISTS "Event managers can create event invitations" ON public.event_invitations;
    CREATE POLICY "Event managers can create event invitations"
    ON public.event_invitations FOR INSERT TO authenticated
    WITH CHECK (
        (invited_by = (SELECT auth.uid()) OR invited_by IS NULL)
        AND public.can_manage_event(event_id)
    );

    DROP POLICY IF EXISTS "Invited users can update invitation status" ON public.event_invitations;
    DROP POLICY IF EXISTS "Invitees can respond or event managers can update invitations" ON public.event_invitations;
    CREATE POLICY "Invitees can respond or event managers can update invitations"
    ON public.event_invitations FOR UPDATE TO authenticated
    USING (
        invited_user_id = (SELECT auth.uid())
        OR invited_by = (SELECT auth.uid())
        OR public.can_manage_event(event_id)
    )
    WITH CHECK (
        invited_user_id = (SELECT auth.uid())
        OR invited_by = (SELECT auth.uid())
        OR public.can_manage_event(event_id)
    );

    DROP POLICY IF EXISTS "Organizers can revoke or invitees can delete invitations" ON public.event_invitations;
    DROP POLICY IF EXISTS "Event managers or invitees can delete invitations" ON public.event_invitations;
    CREATE POLICY "Event managers or invitees can delete invitations"
    ON public.event_invitations FOR DELETE TO authenticated
    USING (
        invited_user_id = (SELECT auth.uid())
        OR invited_by = (SELECT auth.uid())
        OR public.can_manage_event(event_id)
    );
END $$;

-- Allow invited users to read events they are invited to
DO $$
BEGIN
    DROP POLICY IF EXISTS "Allow users to read events" ON public.events;
    CREATE POLICY "Allow users to read events"
    ON public.events
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.calendars c
            WHERE c.id = events.calendar_id
                AND (
                    c.visibility = 'public'
                    OR c.user_id = (SELECT auth.uid())
                    OR (c.group_id IS NOT NULL AND EXISTS (
                        SELECT 1 FROM public.group_members gm
                        WHERE gm.group_id = c.group_id
                          AND gm.user_id = (SELECT auth.uid())
                    ))
                )
        )
        OR EXISTS (
            SELECT 1 FROM public.event_invitations ei
            WHERE ei.event_id = events.id
              AND ei.invited_user_id = (SELECT auth.uid())
        )
    );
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
