ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendars ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_invitations ENABLE ROW LEVEL SECURITY;


-- ------------------------------------------------------------------------------
-- 2. Helper Security Functions (Used by Group RLS Policies)
-- Defined as SECURITY DEFINER with empty search_path to prevent infinite recursion
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_group_member(_group_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.group_members
        WHERE group_id = _group_id AND user_id = (SELECT auth.uid())
    );
$$;

CREATE OR REPLACE FUNCTION public.is_group_admin(_group_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.group_members
        WHERE group_id = _group_id AND user_id = (SELECT auth.uid()) AND role = 'admin'
    );
$$;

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


-- ------------------------------------------------------------------------------
-- 3. Profiles Policies
-- ------------------------------------------------------------------------------
CREATE POLICY "Allow read access"
ON public.profiles
FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "Allow individuals to update their own profile"
ON public.profiles
FOR UPDATE
TO authenticated
USING ((SELECT auth.uid()) = id)
WITH CHECK ((SELECT auth.uid()) = id);


-- ------------------------------------------------------------------------------
-- 4. Calendars Policies
-- ------------------------------------------------------------------------------
CREATE POLICY "Allow users to read public or own calendars"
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

CREATE POLICY "Allow users to insert their own calendars"
ON public.calendars
FOR INSERT
TO authenticated
WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Allow users to update their own calendars"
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

CREATE POLICY "Allow users to delete their own calendars"
ON public.calendars
FOR DELETE
TO authenticated
USING (
    (SELECT auth.uid()) = user_id
    OR (group_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.group_members gm
        WHERE gm.group_id = calendars.group_id
          AND gm.user_id = (SELECT auth.uid())
          AND gm.role = 'admin'
    ))
);


-- ------------------------------------------------------------------------------
-- 5. Events Policies
-- ------------------------------------------------------------------------------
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

CREATE POLICY "Allow users to insert events into own calendars"
ON public.events
FOR INSERT
TO authenticated
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.calendars c
        WHERE c.id = calendar_id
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

CREATE POLICY "Allow users to update own events"
ON public.events
FOR UPDATE
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.calendars c
        WHERE c.id = events.calendar_id
            AND c.user_id = (SELECT auth.uid())
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.calendars c
        WHERE c.id = calendar_id
            AND c.user_id = (SELECT auth.uid())
    )
);

CREATE POLICY "Allow users to delete own events"
ON public.events
FOR DELETE
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.calendars c
        WHERE c.id = events.calendar_id
            AND c.user_id = (SELECT auth.uid())
    )
);


-- ------------------------------------------------------------------------------
-- 6. Friendships Policies
-- ------------------------------------------------------------------------------
CREATE POLICY "Users can view their own friendships"
ON public.friendships
FOR SELECT
TO authenticated
USING (
    (SELECT auth.uid()) IN (sender_id, receiver_id)
);

CREATE POLICY "Users can send friend requests"
ON public.friendships
FOR INSERT
TO authenticated
WITH CHECK (
    (SELECT auth.uid()) = sender_id 
    AND status = 'pending'
);

CREATE POLICY "Users can update their friendship status"
ON public.friendships
FOR UPDATE
TO authenticated
USING (
    (SELECT auth.uid()) IN (sender_id, receiver_id)
)
WITH CHECK (
    (SELECT auth.uid()) IN (sender_id, receiver_id)
);

CREATE POLICY "Users can delete their friendships"
ON public.friendships
FOR DELETE
TO authenticated
USING (
    (SELECT auth.uid()) IN (sender_id, receiver_id)
);


-- ------------------------------------------------------------------------------
-- 7. Groups Policies
-- ------------------------------------------------------------------------------
CREATE POLICY "Members and creators can view group"
ON public.groups
FOR SELECT
TO authenticated
USING (
    created_by = (SELECT auth.uid())
    OR public.is_group_member(id)
);

CREATE POLICY "Users can create groups"
ON public.groups
FOR INSERT
TO authenticated
WITH CHECK (created_by = (SELECT auth.uid()));

CREATE POLICY "Admins or creator can update group"
ON public.groups
FOR UPDATE
TO authenticated
USING (
    created_by = (SELECT auth.uid())
    OR public.is_group_admin(id)
)
WITH CHECK (
    created_by = (SELECT auth.uid())
    OR public.is_group_admin(id)
);

CREATE POLICY "Creator can delete group"
ON public.groups
FOR DELETE
TO authenticated
USING (created_by = (SELECT auth.uid()));


-- ------------------------------------------------------------------------------
-- 8. Group Members Policies
-- ------------------------------------------------------------------------------
CREATE POLICY "Members can view other members in same group"
ON public.group_members
FOR SELECT
TO authenticated
USING (
    user_id = (SELECT auth.uid())
    OR public.is_group_member(group_id)
    OR EXISTS (
        SELECT 1 FROM public.groups g
        WHERE g.id = group_members.group_id
          AND g.created_by = (SELECT auth.uid())
    )
);

CREATE POLICY "Admins or creator can add members"
ON public.group_members
FOR INSERT
TO authenticated
WITH CHECK (
    public.is_group_admin(group_id)
    OR EXISTS (
        SELECT 1 FROM public.groups g
        WHERE g.id = group_id
          AND g.created_by = (SELECT auth.uid())
    )
);

CREATE POLICY "Admins or creator can update member roles"
ON public.group_members
FOR UPDATE
TO authenticated
USING (
    public.is_group_admin(group_id)
    OR EXISTS (
        SELECT 1 FROM public.groups g
        WHERE g.id = group_members.group_id
          AND g.created_by = (SELECT auth.uid())
    )
)
WITH CHECK (
    public.is_group_admin(group_id)
    OR EXISTS (
        SELECT 1 FROM public.groups g
        WHERE g.id = group_id
          AND g.created_by = (SELECT auth.uid())
    )
);

CREATE POLICY "Members can update their own group membership preferences"
ON public.group_members
FOR UPDATE
TO authenticated
USING (
    user_id = (SELECT auth.uid())
)
WITH CHECK (
    user_id = (SELECT auth.uid())
);

CREATE POLICY "Members can leave or admins can remove members"
ON public.group_members
FOR DELETE
TO authenticated
USING (
    user_id = (SELECT auth.uid())
    OR public.is_group_admin(group_id)
    OR EXISTS (
        SELECT 1 FROM public.groups g
        WHERE g.id = group_members.group_id
          AND g.created_by = (SELECT auth.uid())
    )
);


-- ------------------------------------------------------------------------------
-- 9. Event Invitations Policies
-- ------------------------------------------------------------------------------
CREATE POLICY "Users can view event invitations they received or sent"
ON public.event_invitations
FOR SELECT
TO authenticated
USING (
    invited_user_id = (SELECT auth.uid())
    OR invited_by = (SELECT auth.uid())
    OR public.can_manage_event(event_id)
);

CREATE POLICY "Event managers can create event invitations"
ON public.event_invitations
FOR INSERT
TO authenticated
WITH CHECK (
    (invited_by = (SELECT auth.uid()) OR invited_by IS NULL)
    AND public.can_manage_event(event_id)
);

CREATE POLICY "Invitees can respond or event managers can update invitations"
ON public.event_invitations
FOR UPDATE
TO authenticated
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

CREATE POLICY "Event managers or invitees can delete invitations"
ON public.event_invitations
FOR DELETE
TO authenticated
USING (
    invited_user_id = (SELECT auth.uid())
    OR invited_by = (SELECT auth.uid())
    OR public.can_manage_event(event_id)
);


-- ------------------------------------------------------------------------------
-- 10. Notifications Policies
-- ------------------------------------------------------------------------------
CREATE POLICY "Users can view their own notifications"
ON public.notifications
FOR SELECT
TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE POLICY "Authenticated users can create notifications"
ON public.notifications
FOR INSERT
TO authenticated
WITH CHECK (true);

CREATE POLICY "Users can update their own notifications"
ON public.notifications
FOR UPDATE
TO authenticated
USING (user_id = (SELECT auth.uid()))
WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY "Users can delete their own notifications"
ON public.notifications
FOR DELETE
TO authenticated
USING (user_id = (SELECT auth.uid()));


-- ------------------------------------------------------------------------------
-- 11. Push Tokens Policies
-- ------------------------------------------------------------------------------
CREATE POLICY "Users can manage their own push tokens"
ON public.push_tokens
FOR ALL
TO authenticated
USING (user_id = (SELECT auth.uid()))
WITH CHECK (user_id = (SELECT auth.uid()));


-- ------------------------------------------------------------------------------
-- 12. Notification Preferences Policies
-- ------------------------------------------------------------------------------
CREATE POLICY "Users can view their own notification preferences"
ON public.notification_preferences
FOR SELECT
TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE POLICY "Users can update their own notification preferences"
ON public.notification_preferences
FOR ALL
TO authenticated
USING (user_id = (SELECT auth.uid()))
WITH CHECK (user_id = (SELECT auth.uid()));


-- ------------------------------------------------------------------------------
-- 13. Group Invitations Policies
-- ------------------------------------------------------------------------------
CREATE POLICY "Users can view invitations they received or sent"
ON public.group_invitations
FOR SELECT
TO authenticated
USING (
    invited_user_id = (SELECT auth.uid())
    OR invited_by = (SELECT auth.uid())
    OR public.is_group_admin(group_id)
);

CREATE POLICY "Admins and members can create group invitations"
ON public.group_invitations
FOR INSERT
TO authenticated
WITH CHECK (
    invited_by = (SELECT auth.uid())
    AND public.is_group_member(group_id)
);

CREATE POLICY "Invitees can respond or admins can update invitations"
ON public.group_invitations
FOR UPDATE
TO authenticated
USING (
    invited_user_id = (SELECT auth.uid())
    OR public.is_group_admin(group_id)
)
WITH CHECK (
    invited_user_id = (SELECT auth.uid())
    OR public.is_group_admin(group_id)
);


-- ------------------------------------------------------------------------------
-- 14. App Invitations Policies
-- ------------------------------------------------------------------------------
CREATE POLICY "Users can view their sent app invitations"
ON public.app_invitations
FOR SELECT
TO authenticated
USING (inviter_id = (SELECT auth.uid()));

CREATE POLICY "Users can create app invitations"
ON public.app_invitations
FOR INSERT
TO authenticated
WITH CHECK (inviter_id = (SELECT auth.uid()));

