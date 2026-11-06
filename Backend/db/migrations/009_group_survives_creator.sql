-- Migration: 009_group_survives_creator.sql
-- Description: Deleting a creator's account no longer deletes their groups,
--              and only admins can delete a group.

ALTER TABLE public.groups ALTER COLUMN created_by DROP NOT NULL;

ALTER TABLE public.groups DROP CONSTRAINT IF EXISTS groups_created_by_fkey;
ALTER TABLE public.groups
    ADD CONSTRAINT groups_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;

DROP POLICY IF EXISTS "Creator can delete group" ON public.groups;
DROP POLICY IF EXISTS "Admins can delete group" ON public.groups;
CREATE POLICY "Admins can delete group"
ON public.groups
FOR DELETE
TO authenticated
USING (public.is_group_admin(id));
