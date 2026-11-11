import logging
from flask import Blueprint, request, g
from helpers import (
    supabase,
    auth_required,
    get_personal_calendar_id,
    is_uuid,
    invalid_uuid,
    accessible_calendar_ids,
    owns_calendar,
    can_access_calendar,
    fetch_accessible_calendar,
    is_group_member,
    is_group_admin,
    fetch_group,
    are_friends,
    parse_time,
    HEX_COLOR,
    PRIVACY_LEVELS,
    sanitize_event_for_viewer,
    handle_db_error,
    dispatch_notification,
)

logger = logging.getLogger("smart_calendar.events")
events = Blueprint('events', __name__)

EVENT_SELECT = "*, calendars!inner(name, user_id, group_id, default_privacy, visibility)"
EDITABLE_FIELDS = (
    "title",
    "start_time",
    "end_time",
    "description",
    "color",
    "calendar_id",
    "category",
    "privacy_level",
)


def owned_events_query(user_id):
    return supabase.table("events").select(EVENT_SELECT).eq("calendars.user_id", user_id)


def fetch_owned_event(event_id, user_id):
    if not is_uuid(event_id):
        return None
    result = owned_events_query(user_id).eq("id", event_id).limit(1).execute()
    return result.data[0] if result.data else None


def fetch_accessible_event(event_id, user_id):
    """
    Fetches an event if user owns its calendar directly, belongs to its group,
    is an accepted friend of the owner, or if the calendar is public.
    """
    if not is_uuid(event_id):
        return None
    res = (
        supabase.table("events")
        .select("*, calendars(name, user_id, group_id, default_privacy, visibility)")
        .eq("id", event_id)
        .limit(1)
        .execute()
    )
    if not res.data:
        return None
    ev = res.data[0]
    cal = ev.get("calendars") or {}
    owner_id = cal.get("user_id")
    if owner_id and str(owner_id) == str(user_id):
        return ev
    group_id = cal.get("group_id")
    if group_id and is_group_member(group_id, user_id):
        return ev
    if cal.get("visibility") == "public":
        return ev
    if owner_id and are_friends(user_id, owner_id):
        return ev
    return None


def validate_event(event):
    """Returns an error message, or None if the merged event is valid."""
    if not (event.get("title") or "").strip():
        return "Title is required"
    start = parse_time(event.get("start_time"))
    if not start:
        return "start_time must be an ISO 8601 timestamp with a timezone"
    if event.get("end_time") is not None:
        end = parse_time(event["end_time"])
        if not end:
            return "end_time must be an ISO 8601 timestamp with a timezone"
        if end <= start:
            return "end_time must be after start_time"
    color = event.get("color")
    if color is not None and not HEX_COLOR.match(color):
        return "color must be a hex value like #3B82F6"
    privacy = event.get("privacy_level")
    if privacy is not None and privacy not in PRIVACY_LEVELS:
        return f"privacy_level must be one of: {', '.join(PRIVACY_LEVELS)}"
    return None


def notify_group_event(group_id, event_id, event_title, notification_type, calendar_id=None):
    """
    If an event belongs to a group calendar, notify all other group members about
    the event addition, update, or deletion.
    """
    if not group_id or not is_uuid(str(group_id)):
        return

    try:
        group = fetch_group(group_id)
        group_name = group.get("name") if group else "Group"

        actor_id = g.current_user.id
        profile = (
            supabase.table("profiles")
            .select("name, username")
            .eq("id", actor_id)
            .limit(1)
            .execute()
        )
        p = profile.data[0] if profile.data else {}
        actor_name = p.get("name") or p.get("username") or "Someone"

        members_res = (
            supabase.table("group_members")
            .select("user_id")
            .eq("group_id", group_id)
            .execute()
        )
        recipient_ids = [m["user_id"] for m in (members_res.data or []) if m.get("user_id")]
        if not recipient_ids:
            return

        title_display = (event_title or "").strip() or "Untitled Event"
        if notification_type == "group_event_added":
            title = group_name
            message = f"{actor_name} added '{title_display}' to {group_name}"
        elif notification_type == "group_event_updated":
            title = group_name
            message = f"{actor_name} updated '{title_display}' in {group_name}"
        elif notification_type == "group_event_deleted":
            title = group_name
            message = f"{actor_name} cancelled '{title_display}' in {group_name}"
        else:
            title = group_name
            message = f"{actor_name} modified '{title_display}' in {group_name}"

        # For deleted events, column event_id in public.notifications cannot be set
        # because the FK to public.events would fail (or cascade delete).
        # We pass the ID in data instead.
        db_event_id = None if notification_type == "group_event_deleted" else event_id

        dispatch_notification(
            recipient_user_ids=recipient_ids,
            notification_type=notification_type,
            title=title,
            message=message,
            actor_id=actor_id,
            group_id=group_id,
            event_id=db_event_id,
            data={
                "event_id": str(event_id) if event_id else None,
                "group_id": str(group_id),
                "calendar_id": str(calendar_id) if calendar_id else None,
            },
        )
    except Exception as e:
        logger.warning(
            "Failed to notify group %s for event %s (type %s): %s",
            group_id,
            event_id,
            notification_type,
            e,
        )


@events.get('/')
@auth_required
def view_event():
    user_id = g.current_user.id
    calendar_id = request.args.get('calendar_id')
    
    if calendar_id:
        if not is_uuid(calendar_id):
            return invalid_uuid("calendar_id", calendar_id, "query string")

        # Check if user owns it, belongs to group, or is allowed friend/public viewer
        cal = fetch_accessible_calendar(calendar_id, user_id)
        if not cal:
            raw = (
                supabase.table("calendars")
                .select("id, name, user_id, group_id, default_privacy, visibility")
                .eq("id", calendar_id)
                .limit(1)
                .execute()
            )
            if raw.data:
                c = raw.data[0]
                if c.get("visibility") == "public" or (c.get("user_id") and are_friends(user_id, c["user_id"])):
                    cal = c
        if not cal:
            return {"error": f"calendar {calendar_id} not found, or you don't own it, aren't in its group, and aren't friends with its owner"}, 404

        query = (
            supabase.table("events")
            .select("*, calendars(name, user_id, group_id, default_privacy, visibility)")
            .eq("calendar_id", calendar_id)
        )
    else:
        # own calendars plus group calendars, so group events show up in the main list
        try:
            ids = accessible_calendar_ids(user_id)
        except Exception as e:
            return handle_db_error(e, "select calendars for the current user")
        query = (
            supabase.table("events")
            .select("*, calendars(name, user_id, group_id, default_privacy, visibility)")
            .in_("calendar_id", ids)
        )

    start = request.args.get('start')
    end = request.args.get('end')
    if start:
        query = query.gte("start_time", start)
    if end:
        query = query.lt("start_time", end)

    try:
        result = query.order("start_time").execute()
    except Exception as e:
        return handle_db_error(e, "select events")

    # Sanitize each event for the viewer (owners see full details; others receive masked/filtered data)
    sanitized_events = [
        sanitized for ev in result.data
        if (sanitized := sanitize_event_for_viewer(ev, user_id)) is not None
    ]
    return {"events": sanitized_events}, 200


@events.get('/<event_id>')
@auth_required
def get_event(event_id):
    user_id = g.current_user.id
    event = fetch_accessible_event(event_id, user_id)
    if not event:
        return {"error": "Event not found"}, 404

    sanitized = sanitize_event_for_viewer(event, user_id)
    if not sanitized:
        return {"error": "Event not found"}, 404
    return {"event": sanitized}, 200


@events.post('/')
@auth_required
def create_event():
    data = request.get_json(silent=True)
    if not data:
        return {"error": "Missing request body"}, 400

    user_id = g.current_user.id
    event = {field: data.get(field) for field in EDITABLE_FIELDS if field in data}
    error = validate_event(event)
    if error:
        return {"error": error}, 400

    if event.get("calendar_id"):
        if not can_access_calendar(event["calendar_id"], user_id):
            return {"error": "Calendar not found or permission denied"}, 404
    else:
        event["calendar_id"] = get_personal_calendar_id(user_id)

    try:
        created = supabase.table("events").insert(event).execute()
    except Exception as e:
        return handle_db_error(e)
    created_id = created.data[0]["id"]
    event_obj = fetch_accessible_event(created_id, user_id) or created.data[0]

    # Notify group members if event was created on a group calendar
    group_id = None
    cal_info = event_obj.get("calendars") if isinstance(event_obj, dict) else None
    if isinstance(cal_info, dict):
        group_id = cal_info.get("group_id")
    if not group_id and event.get("calendar_id"):
        try:
            cal_row = supabase.table("calendars").select("group_id").eq("id", event["calendar_id"]).limit(1).execute()
            if cal_row.data:
                group_id = cal_row.data[0].get("group_id")
        except Exception:
            pass

    if group_id:
        notify_group_event(
            group_id=group_id,
            event_id=created_id,
            event_title=event_obj.get("title") if isinstance(event_obj, dict) else event.get("title"),
            notification_type="group_event_added",
            calendar_id=event.get("calendar_id"),
        )

    return {"event": event_obj}, 201


@events.put('/<event_id>')
@auth_required
def edit_event(event_id):
    data = request.get_json(silent=True)
    if not data:
        return {"error": "Missing request body"}, 400

    user_id = g.current_user.id
    existing = fetch_accessible_event(event_id, user_id)
    if not existing:
        return {"error": "Event not found"}, 404

    # Ensure only the owner or group admin can edit
    cal = existing.get("calendars") or {}
    owner_id = cal.get("user_id")
    group_id = cal.get("group_id")
    is_owner = owner_id and str(owner_id) == str(user_id)
    is_admin = group_id and is_group_admin(group_id, user_id)
    if not (is_owner or is_admin):
        return {"error": "Permission denied: only the event owner can edit this event"}, 403

    changes = {field: data[field] for field in EDITABLE_FIELDS if field in data}
    error = validate_event({**existing, **changes})
    if error:
        return {"error": error}, 400
    if "calendar_id" in changes and not can_access_calendar(changes["calendar_id"], user_id):
        return {"error": "Calendar not found or permission denied"}, 404

    if changes:
        try:
            supabase.table("events").update(changes).eq("id", event_id).execute()
        except Exception as e:
            return handle_db_error(e)

    updated_event = fetch_accessible_event(event_id, user_id) or existing

    # Notify group members if event belongs to a group calendar
    updated_cal = (updated_event.get("calendars") or {}) if isinstance(updated_event, dict) else {}
    target_group_id = updated_cal.get("group_id") or group_id
    if target_group_id:
        notify_group_event(
            group_id=target_group_id,
            event_id=event_id,
            event_title=updated_event.get("title") or existing.get("title"),
            notification_type="group_event_updated",
            calendar_id=updated_event.get("calendar_id") or existing.get("calendar_id"),
        )

    return {"event": updated_event}, 200


@events.delete('/<event_id>')
@auth_required
def delete_event(event_id):
    user_id = g.current_user.id
    existing = fetch_accessible_event(event_id, user_id)
    if not existing:
        return {"error": "Event not found"}, 404

    # Ensure only the owner or group admin can delete
    cal = existing.get("calendars") or {}
    owner_id = cal.get("user_id")
    group_id = cal.get("group_id")
    is_owner = owner_id and str(owner_id) == str(user_id)
    is_admin = group_id and is_group_admin(group_id, user_id)
    if not (is_owner or is_admin):
        return {"error": "Permission denied: only the event owner can delete this event"}, 403

    try:
        supabase.table("events").delete().eq("id", event_id).execute()
    except Exception as e:
        return handle_db_error(e)

    # If it was on a group calendar, notify group members
    if group_id:
        notify_group_event(
            group_id=group_id,
            event_id=event_id,
            event_title=existing.get("title"),
            notification_type="group_event_deleted",
            calendar_id=existing.get("calendar_id"),
        )

    return "", 204


@events.post('/<event_id>/invitations')
@auth_required
def invite_to_event(event_id):
    """Invite a user or email to a specific event."""
    return {"message": "Not yet Implemented"}, 501


@events.get('/<event_id>/invitations')
@auth_required
def list_event_invitations(event_id):
    """List all invitations sent for this event."""
    return {"message": "Not yet Implemented"}, 501


@events.get('/invitations')
@auth_required
def list_my_event_invitations():
    """List pending event invitations received by the current user."""
    return {"message": "Not yet Implemented"}, 501


@events.put('/invitations/<invitation_id>')
@auth_required
def respond_to_event_invitation(invitation_id):
    """Accept or decline an event invitation."""
    return {"message": "Not yet Implemented"}, 501


@events.delete('/<event_id>/invitations/<invitation_id>')
@auth_required
def cancel_event_invitation(event_id, invitation_id):
    """Cancel a pending event invitation."""
    return {"message": "Not yet Implemented"}, 501
