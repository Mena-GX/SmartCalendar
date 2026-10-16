from flask import Blueprint, request, g
from helpers import supabase, auth_required, get_personal_calendar_id, is_uuid

calendars = Blueprint("calendars", __name__)

CALENDAR_SELECT = "*"
EDITABLE_FIELDS = ("name", "is_favorite")

def owned_calendars_query(userId):
    return supabase.table("calendars").select(CALENDAR_SELECT).eq("user_id", userId)


def validate_calendar(calendar):
    """returns an error message, or None if the merged calendar is valid"""

    if not (calendar.get("name") or "").strip():
        return "Name is required"

    return None

def fetch_owned_calendar(calendarId, userId):
    if not is_uuid(calendarId):
        return None
    result = owned_calendars_query(userId).eq("id", calendarId).limit(1).execute()
    return result.data[0] if result.data else None

@calendars.get('/')
def view_calendars():
    query = owned_calendars_query(g.current_user.id)

    try:
        result = query.order("created_at").execute()
    except Exception as e:
        return {"error":str(e)}, 400
    return {"calendars":result.data}, 200

@calendars.post('/')
def create_calendar():
    data = request.get_json(silent=True);
    if not data:
        return {"error": "Missing request body"}, 400

    user_id = g.current_user_id
    calendar = {field: data.get(field) for field in EDITABLE_FIELDS if field in data}
    error = validate_calendar(calendar)
    if error:
        return {"error": error}, 400

    try:
        created = supabase.table("calendars").insert(calendar).execute()
    except Exception as e:
        return {"error": str(e)}, 400

    return {"calendar": fetch_owned_calendar(created.data[0]["id"], user_id)}, 201 

    

@calendars.put('/<calendar_id>')
def edit_calendar(calendar_id):
    data = request.get_json(silent=True)
    if not data:
        return {"error": "Missing request body"}, 400

    user_id = g.current_user_id
    existing = fetch_owned_calendar(calendar_id, user_id)
    if not existing:
        return {"error": "Calendar not found"}, 404

    changes = {field: data[field] for field in EDITABLE_FIELDS if field in data}
    error = validate_calendar({**existing, **changes})
    if error:
        return {"error":error}, 400

    if changes:
        try:
            supabase.table("calendars").update(changes).eq("id", calendar_id).execute()
        except Exception as e:
            return {"error":str(e)}, 400
    
    return {"calendar": fetch_owned_calendar(calendar_id, user_id)}, 200

@calendars.delete('/<calendar_id>')
def delete_calendar(calendar_id):
    if not fetch_owned_calendar(calendar_id, g.current_user.id):
        return {"error":"Calendar Not Found"}, 404
    supabase.table("calendars").delete().eq("id", calendar_id).execute()
    return "", 204
