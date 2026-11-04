-- 1. Drop application tables
DROP TABLE IF EXISTS public.app_invitations CASCADE;
DROP TABLE IF EXISTS public.group_invitations CASCADE;
DROP TABLE IF EXISTS public.notification_preferences CASCADE;
DROP TABLE IF EXISTS public.push_tokens CASCADE;
DROP TABLE IF EXISTS public.notifications CASCADE;
DROP TABLE IF EXISTS public.event_invitations CASCADE;
DROP TABLE IF EXISTS public.events CASCADE;
DROP TABLE IF EXISTS public.calendars CASCADE;
DROP TABLE IF EXISTS public.group_members CASCADE;
DROP TABLE IF EXISTS public.groups CASCADE;
DROP TABLE IF EXISTS public.friendships CASCADE;
DROP TABLE IF EXISTS public.profiles CASCADE;

-- 2. Drop custom ENUM types
DROP TYPE IF EXISTS public.group_invite_status CASCADE;
DROP TYPE IF EXISTS public.notification_type CASCADE;
DROP TYPE IF EXISTS public.calendar_visibility CASCADE;
DROP TYPE IF EXISTS public.privacy_level CASCADE;
DROP TYPE IF EXISTS public.event_colors CASCADE;
DROP TYPE IF EXISTS public.event_priorities CASCADE;
DROP TYPE IF EXISTS public.friendship_status CASCADE;
DROP TYPE IF EXISTS public.member_roles CASCADE;
DROP TYPE IF EXISTS public.event_invite_status CASCADE;

-- 3. Drop helper security functions & triggers
DROP FUNCTION IF EXISTS public.can_manage_event(UUID) CASCADE;
DROP FUNCTION IF EXISTS public.is_group_member(UUID) CASCADE;
DROP FUNCTION IF EXISTS public.is_group_admin(UUID) CASCADE;
DROP FUNCTION IF EXISTS public.handle_new_group() CASCADE;