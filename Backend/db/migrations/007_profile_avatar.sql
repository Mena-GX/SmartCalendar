-- Migration: 007_profile_avatar.sql
-- Description: Add avatar_url column to profiles table for profile picture support.

ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS avatar_url TEXT;

COMMENT ON COLUMN public.profiles.avatar_url IS 'Profile picture image data stored as a Base64 Data URL (data:image/...) or public image URL';
