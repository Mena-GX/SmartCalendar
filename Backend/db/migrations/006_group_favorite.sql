-- Migration: 006_group_favorite.sql
-- Description: Add is_favorite boolean to group_members, create partial index, and add RLS policy.

-- 1. Add is_favorite column to group_members
ALTER TABLE public.group_members
    ADD COLUMN IF NOT EXISTS is_favorite BOOLEAN NOT NULL DEFAULT false;

-- 2. Create partial index for fast lookup of favorited groups per user
CREATE INDEX IF NOT EXISTS group_members_user_id_favorite_idx
    ON public.group_members (user_id)
    WHERE is_favorite = true;

-- 3. Ensure members can update their own membership preferences under RLS
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'group_members'
          AND policyname = 'Members can update their own group membership preferences'
    ) THEN
        CREATE POLICY "Members can update their own group membership preferences"
        ON public.group_members
        FOR UPDATE
        TO authenticated
        USING (user_id = (SELECT auth.uid()))
        WITH CHECK (user_id = (SELECT auth.uid()));
    END IF;
END $$;
