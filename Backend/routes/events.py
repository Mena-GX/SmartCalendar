from flask import Blueprint, request, g
from helpers import (
    supabase,
    auth_required,
    get_personal_calendar_id,
    is_uuid,
    owns_calendar,
    can_access_calendar,
    is_group_member,
    parse_time,
    HEX_COLOR,
)

events = Blueprint('events', __name__)

# inner join lets us filter on the calendar owner, since the secret key skips rls
EVENT_SELECT = "*, calendars!inner(name, user_id)"
EDITABLE_FIELDS = ("title", "start_time", "end_time", "description", "color", "calendar_id")

def owned_events_query(user_id):
    return supabase.table("events").select(EVENT_SELECT).eq("calendars.user_id", user_id)

def fetch_owned_event(event_id, user_id):
    if not is_uuid(event_id):
        return None
    result = owned_events_query(user_id).eq("id", event_id).limit(1).execute()
    return result.data[0] if result.data else None

def fetch_accessible_event(event_id, user_id):
    """Fetches an event if user owns its calendar directly OR belongs to its group."""
    if not is_uuid(event_id):
        return None
    owned = fetch_owned_event(event_id, user_id)
    if owned:
        return owned
    res = supabase.table("events").select("*, calendars(name, user_id, group_id)").eq("id", event_id).limit(1).execute()
    if not res.data:
        return None
    ev = res.data[0]
    cal = ev.get("calendars") or {}
    if cal.get("user_id") == user_id:
        return ev
    group_id = cal.get("group_id")
    if group_id and is_group_member(group_id, user_id):
        return ev
    return None

def validate_event(event):
    """returns an error message, or None if the merged event is valid"""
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
    return None

@events.get('/')
@auth_required
def view_event():
    user_id = g.current_user.id
    calendar_id = request.args.get('calendar_id')
    if calendar_id:
        if not can_access_calendar(calendar_id, user_id):
            return {"error": "Calendar not found"}, 404
        query = supabase.table("events").select("*, calendars(name, user_id, group_id)").eq("calendar_id", calendar_id)
    else:
        query = owned_events_query(user_id)

    start = request.args.get('start')
    end = request.args.get('end')
    if start:
        query = query.gte("start_time", start)
    if end:
        query = query.lt("start_time", end)
    try:
        result = query.order("start_time").execute()
    except Exception as e:
        return {"error": str(e)}, 400
    return {"events": result.data}, 200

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
            return {"error": "Calendar not found"}, 404
    else:
        event["calendar_id"] = get_personal_calendar_id(user_id)

    try:
        created = supabase.table("events").insert(event).execute()
    except Exception as e:
        return {"error": str(e)}, 400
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

    changes = {field: data[field] for field in EDITABLE_FIELDS if field in data}
    error = validate_event({**existing, **changes})
    if error:
        return {"error": error}, 400
    if "calendar_id" in changes and not can_access_calendar(changes["calendar_id"], user_id):
        return {"error": "Calendar not found"}, 404

    if changes:
        try:
            supabase.table("events").update(changes).eq("id", event_id).execute()
        except Exception as e:
            return {"error": str(e)}, 400
    return {"event": fetch_accessible_event(event_id, user_id)}, 200

@events.delete('/<event_id>')
@auth_required
def delete_event(event_id):
    if not fetch_accessible_event(event_id, g.current_user.id):
        return {"error": "Event not found"}, 404
    supabase.table("events").delete().eq("id", event_id).execute()
    return "", 204
