-- run once on an existing database created from the old schema.sql

ALTER TABLE public.events ADD COLUMN IF NOT EXISTS description TEXT;

ALTER TABLE public.events ALTER COLUMN color DROP DEFAULT;
ALTER TABLE public.events
    ALTER COLUMN color TYPE TEXT
    USING CASE color::TEXT
        WHEN 'red' THEN '#EF4444'
        WHEN 'blue' THEN '#3B82F6'
        WHEN 'green' THEN '#22C55E'
        ELSE '#808080'
    END;
ALTER TABLE public.events ALTER COLUMN color SET DEFAULT '#808080';
ALTER TABLE public.events ALTER COLUMN color SET NOT NULL;
ALTER TABLE public.events
    ADD CONSTRAINT events_color_hex CHECK (color ~ '^#[0-9A-Fa-f]{6}$');

DROP TYPE IF EXISTS public.event_colors;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    INSERT INTO public.profiles (id, username, email, name)
    VALUES (
        NEW.id,
        NEW.raw_user_meta_data->>'username',
        NEW.email,
        NEW.raw_user_meta_data->>'name'
    );
    INSERT INTO public.calendars (user_id, name)
    VALUES (NEW.id, 'Personal');
    RETURN NEW;
END;
$$;

-- backfill a personal calendar for users who signed up before this migration
INSERT INTO public.calendars (user_id, name)
SELECT p.id, 'Personal'
FROM public.profiles p
WHERE NOT EXISTS (
    SELECT 1 FROM public.calendars c
    WHERE c.user_id = p.id AND c.name = 'Personal'
);
