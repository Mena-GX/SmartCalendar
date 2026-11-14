CREATE TABLE public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    avatar_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


CREATE TYPE calendar_visibility AS ENUM (
    'private',
    'public'
);

CREATE TYPE privacy_level AS ENUM (
    'details',
    'category',
    'busy',
    'private'
);

CREATE TABLE public.calendars (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    group_id UUID REFERENCES public.groups(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    is_favorite BOOLEAN NOT NULL DEFAULT false,
    visibility calendar_visibility NOT NULL DEFAULT 'private',
    default_privacy privacy_level NOT NULL DEFAULT 'busy',
    source TEXT NOT NULL DEFAULT 'local' CHECK (source IN ('local', 'ics_feed', 'google', 'apple')),
    sync_url TEXT,
    last_synced_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT calendar_owner_check CHECK (user_id IS NOT NULL OR group_id IS NOT NULL)
);

CREATE INDEX calendars_user_id_idx ON public.calendars (user_id);
CREATE UNIQUE INDEX calendars_group_id_idx ON public.calendars (group_id) WHERE group_id IS NOT NULL;


CREATE TYPE event_priorities AS ENUM (
    'normal',
    'important'
);

CREATE TABLE public.events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    calendar_id UUID NOT NULL REFERENCES public.calendars(id) ON DELETE CASCADE,
    external_id TEXT,
    title TEXT NOT NULL,
    description TEXT,
    category TEXT,
    privacy_level privacy_level DEFAULT NULL,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ,
    location_name TEXT,
    latitude NUMERIC(9, 6) CHECK (latitude BETWEEN -90 AND 90),
    longitude NUMERIC(9, 6) CHECK (longitude BETWEEN -180 AND 180),
    color TEXT NOT NULL DEFAULT '#808080' CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
    priority event_priorities DEFAULT 'normal',
    recurrence_id TEXT,
    recurrence_index INTEGER,
    repeat_mode TEXT NOT NULL DEFAULT 'none',
    recurrence_settings JSONB,
    recurrence_start_date DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT valid_event_time_range CHECK (end_time IS NULL OR end_time >= start_time)
);

CREATE INDEX events_calendar_id_start_time_idx ON public.events (calendar_id, start_time);
ALTER TABLE public.events ADD CONSTRAINT events_calendar_external_id_key UNIQUE (calendar_id, external_id);
CREATE INDEX events_privacy_level_idx ON public.events (privacy_level) WHERE privacy_level IS NOT NULL;
CREATE INDEX events_category_idx ON public.events (category) WHERE category IS NOT NULL;
CREATE INDEX idx_events_recurrence_id ON public.events (recurrence_id) WHERE recurrence_id IS NOT NULL;
CREATE INDEX idx_events_recurrence_series_order ON public.events (recurrence_id, start_time) WHERE recurrence_id IS NOT NULL;


CREATE TYPE friendship_status AS ENUM (
    'pending',
    'accepted',
    'rejected'
);

CREATE TABLE public.friendships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    receiver_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    status friendship_status NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT no_self_friendship CHECK (sender_id != receiver_id)
);

CREATE UNIQUE INDEX unique_friendship_pair 
ON public.friendships (LEAST(sender_id, receiver_id), GREATEST(sender_id, receiver_id));

CREATE INDEX friendships_sender_id_idx ON public.friendships (sender_id);
CREATE INDEX friendships_receiver_id_idx ON public.friendships (receiver_id);


CREATE TABLE public.groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX groups_created_by_idx ON public.groups (created_by);


CREATE TYPE member_roles AS ENUM (
    'admin',
    'member'
);

CREATE TABLE public.group_members (
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    role member_roles NOT NULL DEFAULT 'member',
    joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    is_favorite BOOLEAN NOT NULL DEFAULT false,
    PRIMARY KEY (group_id, user_id)
);

CREATE INDEX group_members_user_id_idx ON public.group_members (user_id);
CREATE INDEX group_members_user_id_favorite_idx ON public.group_members (user_id) WHERE is_favorite = true;


CREATE TYPE event_invite_status AS ENUM (
    'pending',
    'accepted',
    'rejected',
    'canceled'
);

CREATE TABLE public.event_invitations (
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

CREATE UNIQUE INDEX unique_active_event_invite_user
    ON public.event_invitations (event_id, invited_user_id)
    WHERE status = 'pending' AND invited_user_id IS NOT NULL;

CREATE UNIQUE INDEX unique_active_event_invite_email
    ON public.event_invitations (event_id, lower(invited_email))
    WHERE status = 'pending' AND invited_email IS NOT NULL;

CREATE INDEX event_invitations_event_id_idx ON public.event_invitations (event_id);
CREATE INDEX event_invitations_invited_user_id_idx ON public.event_invitations (invited_user_id);
CREATE INDEX event_invitations_invited_by_idx ON public.event_invitations (invited_by);
CREATE INDEX event_invitations_status_idx ON public.event_invitations (status);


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

CREATE TABLE public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    type notification_type NOT NULL DEFAULT 'general',
    actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    group_id UUID REFERENCES public.groups(id) ON DELETE CASCADE,
    event_id UUID REFERENCES public.events(id) ON DELETE CASCADE,
    message TEXT NOT NULL,
    data JSONB DEFAULT '{}'::jsonb,
    is_read BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Fast lookup for user notifications ordered by newest first
CREATE INDEX notifications_user_id_created_at_idx ON public.notifications (user_id, created_at DESC);
CREATE INDEX notifications_user_id_unread_idx ON public.notifications (user_id, is_read) WHERE is_read = false;
CREATE INDEX notifications_event_id_idx ON public.notifications (event_id);
CREATE INDEX notifications_group_id_idx ON public.notifications (group_id) WHERE group_id IS NOT NULL;


CREATE TABLE public.push_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    token TEXT NOT NULL,
    device_platform TEXT CHECK (device_platform IN ('ios', 'android', 'web')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT unique_user_push_token UNIQUE (user_id, token)
);

CREATE INDEX push_tokens_user_id_idx ON public.push_tokens (user_id);


CREATE TABLE public.notification_preferences (
    user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
    push_enabled BOOLEAN NOT NULL DEFAULT true,
    email_enabled BOOLEAN NOT NULL DEFAULT true,
    notify_group_events BOOLEAN NOT NULL DEFAULT true,
    notify_friend_requests BOOLEAN NOT NULL DEFAULT true,
    notify_group_invites BOOLEAN NOT NULL DEFAULT true,
    notify_event_invites BOOLEAN NOT NULL DEFAULT true,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


CREATE TYPE group_invite_status AS ENUM (
    'pending',
    'accepted',
    'rejected',
    'canceled'
);

CREATE TABLE public.group_invitations (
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

CREATE UNIQUE INDEX unique_active_group_invite_user
    ON public.group_invitations (group_id, invited_user_id)
    WHERE status = 'pending' AND invited_user_id IS NOT NULL;

CREATE UNIQUE INDEX unique_active_group_invite_email
    ON public.group_invitations (group_id, lower(invited_email))
    WHERE status = 'pending' AND invited_email IS NOT NULL;

CREATE INDEX group_invitations_invited_user_id_idx ON public.group_invitations (invited_user_id);
CREATE INDEX group_invitations_invited_by_idx ON public.group_invitations (invited_by);
CREATE INDEX group_invitations_status_idx ON public.group_invitations (status);


CREATE TABLE public.app_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    inviter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    group_id UUID REFERENCES public.groups(id) ON DELETE SET NULL,
    event_id UUID REFERENCES public.events(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'expired')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX app_invitations_email_idx ON public.app_invitations (lower(email));
CREATE INDEX app_invitations_event_id_idx ON public.app_invitations (event_id) WHERE event_id IS NOT NULL;
