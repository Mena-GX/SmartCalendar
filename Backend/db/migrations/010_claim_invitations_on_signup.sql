-- Migration: 010_claim_invitations_on_signup.sql
-- Description: Auto-claim pending group, event, and app invitations when a newly
--              invited user signs up or accepts an email invite. Also generates
--              the corresponding in-app notifications.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER 
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    -- 1. Create user profile
    INSERT INTO public.profiles (id, username, email, name)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'username', split_part(COALESCE(NEW.email, NEW.raw_user_meta_data->>'email', 'user'), '@', 1)),
        COALESCE(NEW.email, NEW.raw_user_meta_data->>'email'),
        COALESCE(NEW.raw_user_meta_data->>'name', 'New User')
    )
    ON CONFLICT (id) DO UPDATE
    SET 
        email = EXCLUDED.email,
        name = COALESCE(public.profiles.name, EXCLUDED.name);

    -- 2. Create default personal calendar
    INSERT INTO public.calendars (user_id, name)
    VALUES (NEW.id, 'Personal')
    ON CONFLICT DO NOTHING;

    -- 3. Auto-claim pending group invitations sent to this email address
    UPDATE public.group_invitations
    SET invited_user_id = NEW.id,
        updated_at = now()
    WHERE lower(invited_email) = lower(NEW.email)
      AND invited_user_id IS NULL;

    -- 4. Auto-claim pending event invitations sent to this email address
    UPDATE public.event_invitations
    SET invited_user_id = NEW.id,
        updated_at = now()
    WHERE lower(invited_email) = lower(NEW.email)
      AND invited_user_id IS NULL;

    -- 5. Mark pending app invitations as accepted
    UPDATE public.app_invitations
    SET status = 'accepted'
    WHERE lower(email) = lower(NEW.email)
      AND status = 'pending';

    -- 6. Populate in-app notifications for claimed group invitations
    INSERT INTO public.notifications (user_id, actor_id, group_id, type, message, data)
    SELECT 
        NEW.id,
        gi.invited_by,
        gi.group_id,
        'group_invite_received'::public.notification_type,
        'You have been invited to join ' || g.name,
        jsonb_build_object('invitation_id', gi.id)
    FROM public.group_invitations gi
    JOIN public.groups g ON g.id = gi.group_id
    WHERE gi.invited_user_id = NEW.id
      AND gi.status = 'pending';

    -- 7. Populate in-app notifications for claimed event invitations
    INSERT INTO public.notifications (user_id, actor_id, event_id, type, message, data)
    SELECT 
        NEW.id,
        ei.invited_by,
        ei.event_id,
        'event_invite_received'::public.notification_type,
        'You have been invited to attend ' || e.title,
        jsonb_build_object('invitation_id', ei.id)
    FROM public.event_invitations ei
    JOIN public.events e ON e.id = ei.event_id
    WHERE ei.invited_user_id = NEW.id
      AND ei.status = 'pending';

    RETURN NEW;
END;
$$;
