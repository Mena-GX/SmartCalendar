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
    are_friends,
    parse_time,
    HEX_COLOR,
    PRIVACY_LEVELS,
    sanitize_event_for_viewer,
    handle_db_error,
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


def json_body():
    """Returns (data, None) or (None, error response) when the body isn't a JSON object."""
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return None, ({"error": "request body must be a JSON object sent with Content-Type: application/json"}, 400)
    return data, None


def owned_events_query(user_id):
    return supabase.table("events").select(EVENT_SELECT).eq("calendars.user_id", user_id)


def fetch_owned_event(event_id, user_id):
    if not is_uuid(event_id):
        return None
    result = owned_events_query(user_id).eq("id", event_id).limit(1).execute()
    return result.data[0] if result.data else None


def fetch_event_invitation(invitation_id):
    """Fetches an event invitation row by ID, or None if invalid or not found."""
    if not is_uuid(invitation_id):
        return None
    res = (
        supabase.table("event_invitations")
        .select("id, event_id, invited_user_id, status, created_at")
        .eq("id", invitation_id)
        .limit(1)
        .execute()
    )
    return res.data[0] if res.data else None


def can_manage_event(event_id, user_id):
    """True when the user owns the event's calendar or belongs to its group."""
    if not is_uuid(event_id):
        return False
    event = fetch_accessible_event(event_id, user_id)
    if not event:
        return False
    cal = event.get("calendars") or {}
    owner_id = cal.get("user_id")
    group_id = cal.get("group_id")
    is_owner = owner_id and str(owner_id) == str(user_id)
    is_group_member_of_owner = group_id and is_group_member(group_id, user_id)
    return bool(is_owner or is_group_member_of_owner)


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
    return {"event": fetch_accessible_event(created_id, user_id) or created.data[0]}, 201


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
    return {"event": fetch_accessible_event(event_id, user_id)}, 200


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
    return "", 204


@events.post('/<event_id>/invitations')
@auth_required
def invite_to_event(event_id):
    """Invite a user to a specific event."""
    if not is_uuid(event_id):
        return invalid_uuid("event_id", event_id)

    user_id = g.current_user.id
    event = fetch_accessible_event(event_id, user_id)
    if not event:
        return {"error": "Event not found"}, 404
    if not can_manage_event(event_id, user_id):
        return {"error": "Permission denied: only the event owner or group member can invite people to this event"}, 403

    data, error = json_body()
    if error:
        return error

    target_user_id = data.get("user_id")
    if not target_user_id:
        return {"error": "user_id in request body is required"}, 400
    if not is_uuid(target_user_id):
        return invalid_uuid("user_id", target_user_id, "request body")

    try:
        profile_res = supabase.table("profiles").select("id, username, name").eq("id", target_user_id).limit(1).execute()
    except Exception as exc:
        return handle_db_error(exc, "select profile to invite")
    if not profile_res.data:
        return {"error": f"user {target_user_id} not found"}, 404

    try:
        pending = (
            supabase.table("event_invitations")
            .select("id")
            .eq("event_id", event_id)
            .eq("invited_user_id", target_user_id)
            .eq("status", "pending")
            .limit(1)
            .execute()
        )
    except Exception as exc:
        return handle_db_error(exc, "select pending event_invitations")
    if pending.data:
        return {"error": f"user {target_user_id} already has a pending invitation to event {event_id}"}, 409

    try:
        insert_res = (
            supabase.table("event_invitations")
            .insert({
                "event_id": event_id,
                "invited_user_id": target_user_id,
            })
            .execute()
        )
    except Exception as exc:
        return handle_db_error(exc, "insert into event_invitations")
    if not insert_res.data:
        return {"error": "failed to insert into event_invitations: the database returned no row"}, 500

    invitation = insert_res.data[0]

    try:
        supabase.table("notifications").insert({
            "user_id": target_user_id,
            "type": "event_invite_received",
            "actor_id": user_id,
            "event_id": event_id,
            "message": f"You've been invited to attend {event.get('title') or 'this event'}",
            "data": {"invitation_id": invitation["id"]},
        }).execute()
    except Exception as exc:
        logger.warning("Failed to create event invite notification for %s: %s", invitation["id"], exc)

    return {"invitation": invitation, "message": "Invitation sent successfully"}, 201


@events.get('/<event_id>/invitations')
@auth_required
def list_event_invitations(event_id):
    """List all invitations sent for this event."""
    if not is_uuid(event_id):
        return invalid_uuid("event_id", event_id)

    user_id = g.current_user.id
    event = fetch_accessible_event(event_id, user_id)
    if not event:
        return {"error": "Event not found"}, 404
    if not can_manage_event(event_id, user_id):
        return {"error": "Permission denied: you do not manage this event"}, 403

    status = request.args.get("status", "pending").lower().strip()
    try:
        query = (
            supabase.table("event_invitations")
            .select(
                "id, event_id, invited_user_id, status, created_at, "
                "invitee:profiles!invited_user_id(id, name, username)"
            )
            .eq("event_id", event_id)
            .order("created_at", desc=True)
        )
        if status != "all":
            query = query.eq("status", status)
        res = query.execute()
    except Exception as exc:
        return handle_db_error(exc, f"select event invitations for event {event_id}")

    invitations = []
    for row in res.data or []:
        invitations.append({
            "id": row["id"],
            "event_id": row["event_id"],
            "status": row["status"],
            "invited_user_id": row.get("invited_user_id"),
            "created_at": row.get("created_at"),
            "invitee": row.get("invitee") or {},
        })
    return {"invitations": invitations}, 200


@events.get('/invitations')
@auth_required
def list_my_event_invitations():
    """List pending event invitations received by the current user."""
    try:
        res = (
            supabase.table("event_invitations")
            .select("id, event_id, status, created_at, events(title)")
            .eq("invited_user_id", g.current_user.id)
            .eq("status", "pending")
            .order("created_at", desc=True)
            .execute()
        )
    except Exception as exc:
        return handle_db_error(exc, "select event_invitations for the current user")

    invitations = []
    for row in res.data or []:
        event_row = row.get("events") or {}
        invitations.append({
            "id": row["id"],
            "event_id": row["event_id"],
            "event_title": event_row.get("title"),
            "status": row["status"],
            "created_at": row.get("created_at"),
        })
    return {"invitations": invitations}, 200


@events.put('/invitations/<invitation_id>')
@auth_required
def respond_to_event_invitation(invitation_id):
    """Accept or decline an event invitation."""
    if not is_uuid(invitation_id):
        return invalid_uuid("invitation_id", invitation_id)

    data, error = json_body()
    if error:
        return error

    accepted = data.get("accepted")
    if not isinstance(accepted, bool):
        return {"error": f"accepted in request body must be true or false, got {accepted!r}"}, 400

    invitation = fetch_event_invitation(invitation_id)
    if not invitation:
        return {"error": f"invitation {invitation_id} not found"}, 404

    user_id = g.current_user.id
    if str(invitation.get("invited_user_id")) != str(user_id):
        return {"error": f"you must be the invited user of invitation {invitation_id} to respond to it"}, 403
    if invitation["status"] != "pending":
        return {"error": f"invitation {invitation_id} must be pending to respond to it, got status '{invitation['status']}'"}, 400

    status = "accepted" if accepted else "rejected"
    try:
        supabase.table("event_invitations").update({
            "status": status,
        }).eq("id", invitation_id).execute()
    except Exception as exc:
        return handle_db_error(exc, f"update event invitation {invitation_id}")

    return {"message": f"Invitation {status}"}, 200


@events.delete('/<event_id>/invitations/<invitation_id>')
@auth_required
def cancel_event_invitation(event_id, invitation_id):
    """Cancel a pending event invitation."""
    if not is_uuid(event_id):
        return invalid_uuid("event_id", event_id)
    if not is_uuid(invitation_id):
        return invalid_uuid("invitation_id", invitation_id)

    user_id = g.current_user.id
    event = fetch_accessible_event(event_id, user_id)
    if not event:
        return {"error": "Event not found"}, 404

    invitation = fetch_event_invitation(invitation_id)
    if not invitation or str(invitation.get("event_id")) != str(event_id):
        return {"error": f"invitation {invitation_id} not found in event {event_id}"}, 404

    if not can_manage_event(event_id, user_id):
        return {"error": "Permission denied: you do not manage this event"}, 403
    if invitation.get("status") != "pending":
        return {"error": f"invitation {invitation_id} cannot be canceled because its status is '{invitation.get('status')}'"}, 400

    try:
        supabase.table("event_invitations").update({
            "status": "canceled",
        }).eq("id", invitation_id).execute()
    except Exception as exc:
        return handle_db_error(exc, f"cancel event invitation {invitation_id}")

    try:
        supabase.table("notifications").delete().eq("type", "event_invite_received").eq("event_id", event_id).filter("data->>invitation_id", "eq", invitation_id).execute()
    except Exception as exc:
        logger.warning("Failed to clean up notification for canceled invitation %s: %s", invitation_id, exc)

    return {"message": "Invitation canceled successfully"}, 200
