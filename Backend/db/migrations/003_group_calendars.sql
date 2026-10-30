-- Migration: 003_group_calendars.sql
-- Description: Add group calendar support and automatically create a calendar when a group is created.

-- 1. Make user_id nullable on public.calendars (so group calendars don't require an individual owner)
ALTER TABLE public.calendars ALTER COLUMN user_id DROP NOT NULL;

-- 2. Add group_id foreign key referencing public.groups
ALTER TABLE public.calendars
    ADD COLUMN IF NOT EXISTS group_id UUID REFERENCES public.groups(id) ON DELETE CASCADE;

-- 3. Ensure a calendar belongs to either a user or a group (or both)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'calendar_owner_check'
    ) THEN
        ALTER TABLE public.calendars
            ADD CONSTRAINT calendar_owner_check CHECK (user_id IS NOT NULL OR group_id IS NOT NULL);
    END IF;
END $$;

-- 4. Create an index on group_id (enforcing 1 primary calendar per group)
CREATE UNIQUE INDEX IF NOT EXISTS calendars_group_id_unique_idx
    ON public.calendars (group_id)
    WHERE group_id IS NOT NULL;

-- 5. Update handle_new_group() trigger function to create a calendar for each new group
CREATE OR REPLACE FUNCTION public.handle_new_group()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    -- 1. Automatically assign creator as admin member
    INSERT INTO public.group_members (group_id, user_id, role)
    VALUES (NEW.id, NEW.created_by, 'admin');

    -- 2. Automatically create the corresponding group calendar
    INSERT INTO public.calendars (group_id, name)
    VALUES (NEW.id, NEW.name);

    RETURN NEW;
END;
$$;

-- 6. Ensure trigger exists on public.groups
DROP TRIGGER IF EXISTS on_group_created ON public.groups;
CREATE TRIGGER on_group_created
    AFTER INSERT ON public.groups
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_group();

-- 7. Backfill calendars for any existing groups that do not have one yet
INSERT INTO public.calendars (group_id, name)
SELECT g.id, g.name
FROM public.groups g
WHERE NOT EXISTS (
    SELECT 1 FROM public.calendars c WHERE c.group_id = g.id
);

-- 8. Update RLS policies to allow group members to read/interact with group calendars and events
DROP POLICY IF EXISTS "Allow users to read public or own calendars" ON public.calendars;
CREATE POLICY "Allow users to read accessible calendars"
ON public.calendars
FOR SELECT
TO authenticated
USING (
    visibility = 'public'
    OR (SELECT auth.uid()) = user_id
    OR (group_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.group_members gm
        WHERE gm.group_id = calendars.group_id
          AND gm.user_id = (SELECT auth.uid())
    ))
);

DROP POLICY IF EXISTS "Allow users to update their own calendars" ON public.calendars;
CREATE POLICY "Allow users to update their own or admin group calendars"
ON public.calendars
FOR UPDATE
TO authenticated
USING (
    (SELECT auth.uid()) = user_id
    OR (group_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.group_members gm
        WHERE gm.group_id = calendars.group_id
          AND gm.user_id = (SELECT auth.uid())
          AND gm.role = 'admin'
    ))
)
WITH CHECK (
    (SELECT auth.uid()) = user_id
    OR (group_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.group_members gm
        WHERE gm.group_id = calendars.group_id
          AND gm.user_id = (SELECT auth.uid())
          AND gm.role = 'admin'
    ))
);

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
);

DROP POLICY IF EXISTS "Allow users to insert events into own calendars" ON public.events;
CREATE POLICY "Allow users to insert events into accessible calendars"
ON public.events
FOR INSERT
TO authenticated
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.calendars c
        WHERE c.id = events.calendar_id
          AND (
              c.user_id = (SELECT auth.uid())
              OR (c.group_id IS NOT NULL AND EXISTS (
                  SELECT 1 FROM public.group_members gm
                  WHERE gm.group_id = c.group_id
                    AND gm.user_id = (SELECT auth.uid())
              ))
          )
    )
);
