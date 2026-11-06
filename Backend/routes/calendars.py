from datetime import datetime, date, time, timezone
from urllib.parse import unquote
from uuid import UUID
from flask import Blueprint, request, g
import httpx
from icalendar import Calendar
from helpers import (
    supabase,
    auth_required,
    get_personal_calendar_id,
    is_uuid,
    fetch_owned_calendar,
    accessible_calendar_ids,
    PRIVACY_LEVELS,
    handle_db_error,
)

calendars = Blueprint("calendars", __name__)

CALENDAR_SELECT = "*"
EDITABLE_FIELDS = ("name", "is_favorite", "visibility", "default_privacy", "source", "sync_url")


def validate_calendar(calendar):
    """Returns an error message, or None if the merged calendar is valid."""
    if not (calendar.get("name") or "").strip():
        return "Name is required"
    if calendar.get("default_privacy") and calendar["default_privacy"] not in PRIVACY_LEVELS:
        return f"default_privacy must be one of: {', '.join(PRIVACY_LEVELS)}"
    return None


def parse_ics_dt(prop):
    """Converts an icalendar date or datetime property into a UTC ISO 8601 string."""
    if not prop:
        return None
    val = prop.dt
    if isinstance(val, datetime):
        if val.tzinfo is None:
            return val.replace(tzinfo=timezone.utc).isoformat()
        return val.astimezone(timezone.utc).isoformat()
    elif isinstance(val, date):
        # All-day event: normalize to midnight UTC
        return datetime.combine(val, time.min, tzinfo=timezone.utc).isoformat()
    return None


def fetch_and_parse_ics(feed_url, default_color="#3B82F6"):
    """
    Fetches and parses an iCalendar feed (.ics / webcal).
    Works with both Apple Calendar (iCloud) and Google Calendar secret iCal feeds.
    """
    url = feed_url.strip()
    if url.lower().startswith("webcal://"):
        url = "https://" + url[9:]
    elif not (url.lower().startswith("http://") or url.lower().startswith("https://")):
        raise ValueError("URL must start with http://, https://, or webcal://")

    headers = {"User-Agent": "SmartCalendar/1.0 (Calendar Sync Engine)"}
    with httpx.Client(timeout=25.0, follow_redirects=True, headers=headers) as client:
        response = client.get(url)
        response.raise_for_status()

    cal = Calendar.from_ical(response.text)
    cal_name = str(cal.get("X-WR-CALNAME") or "").strip() or None

    events_data = []
    for component in cal.walk("VEVENT"):
        uid = str(component.get("uid") or "").strip()
        if not uid:
            continue

        summary = str(component.get("summary") or "").strip() or "Untitled Event"
        description = str(component.get("description") or "").strip() or None
        location = str(component.get("location") or "").strip() or None

        start_dt = parse_ics_dt(component.get("dtstart"))
        if not start_dt:
            continue

        end_dt = parse_ics_dt(component.get("dtend"))
        if not end_dt and component.get("duration"):
            try:
                raw_start = component.get("dtstart").dt
                dur = component.get("duration").dt
                end_calc = raw_start + dur
                if isinstance(end_calc, datetime):
                    end_dt = (
                        end_calc.replace(tzinfo=timezone.utc)
                        if end_calc.tzinfo is None
                        else end_calc.astimezone(timezone.utc)
                    ).isoformat()
                elif isinstance(end_calc, date):
                    end_dt = datetime.combine(end_calc, time.min, tzinfo=timezone.utc).isoformat()
            except Exception:
                end_dt = start_dt
        elif not end_dt:
            end_dt = start_dt

        events_data.append({
            "external_id": uid,
            "title": summary,
            "description": description,
            "location_name": location,
            "start_time": start_dt,
            "end_time": end_dt,
            "color": default_color,
        })

    return cal_name, events_data


def sync_calendar_events(calendar_id, feed_url, default_color="#3B82F6"):
    """Fetches remote events and batch-upserts them using on_conflict="calendar_id,external_id"."""
    cal_name, raw_events = fetch_and_parse_ics(feed_url, default_color=default_color)

    events_to_upsert = []
    for ev in raw_events:
        ev_copy = dict(ev)
        ev_copy["calendar_id"] = calendar_id
        events_to_upsert.append(ev_copy)

    if events_to_upsert:
        # Upsert in chunks of 100 to avoid payload size constraints
        chunk_size = 100
        for i in range(0, len(events_to_upsert), chunk_size):
            chunk = events_to_upsert[i:i + chunk_size]
            supabase.table("events").upsert(
                chunk,
                on_conflict="calendar_id,external_id"
            ).execute()

    now_iso = datetime.now(timezone.utc).isoformat()
    supabase.table("calendars").update({"last_synced_at": now_iso}).eq("id", calendar_id).execute()

    return cal_name, len(events_to_upsert)


@calendars.get('/')
@auth_required
def view_calendars():
    # own calendars plus the calendars of every group the user is in
    try:
        ids = accessible_calendar_ids(g.current_user.id)
        result = (
            supabase.table("calendars")
            .select(CALENDAR_SELECT)
            .in_("id", ids)
            .order("created_at")
            .execute()
        )
    except Exception as e:
        return handle_db_error(e, "select calendars for the current user")
    return {"calendars": result.data}, 200


@calendars.post('/')
@auth_required
def create_calendar():
    data = request.get_json(silent=True)
    if not data:
        return {"error": "Missing request body"}, 400

    user_id = g.current_user.id
    calendar = {field: data.get(field) for field in EDITABLE_FIELDS if field in data}
    calendar["user_id"] = user_id
    error = validate_calendar(calendar)
    if error:
        return {"error": error}, 400

    try:
        created = supabase.table("calendars").insert(calendar).execute()
    except Exception as e:
        return handle_db_error(e)

    return {"calendar": fetch_owned_calendar(created.data[0]["id"], user_id)}, 201


@calendars.put('/<calendar_id>')
@auth_required
def edit_calendar(calendar_id):
    data = request.get_json(silent=True)
    if not data:
        return {"error": "Missing request body"}, 400

    user_id = g.current_user.id
    existing = fetch_owned_calendar(calendar_id, user_id)
    if not existing:
        return {"error": "Calendar not found"}, 404

    changes = {field: data[field] for field in EDITABLE_FIELDS if field in data}
    error = validate_calendar({**existing, **changes})
    if error:
        return {"error": error}, 400

    if changes:
        try:
            supabase.table("calendars").update(changes).eq("id", calendar_id).execute()
        except Exception as e:
            return handle_db_error(e)

    return {"calendar": fetch_owned_calendar(calendar_id, user_id)}, 200


@calendars.delete('/<calendar_id>')
@auth_required
def delete_calendar(calendar_id):
    if not fetch_owned_calendar(calendar_id, g.current_user.id):
        return {"error": "Calendar Not Found"}, 404
    try:
        supabase.table("calendars").delete().eq("id", calendar_id).execute()
    except Exception as e:
        return handle_db_error(e)
    return "", 204


@calendars.post('/import')
@auth_required
def import_calendar():
    """
    Imports a calendar from an Apple or Google iCal (.ics / webcal) feed URL.
    Creates a new calendar and imports all existing events.
    """
    data = request.get_json(silent=True)
    if not data or not data.get("url"):
        return {"error": "A calendar .ics or webcal 'url' is required"}, 400

    feed_url = data.get("url").strip()
    custom_name = data.get("name")
    color = data.get("color", "#3B82F6")
    user_id = g.current_user.id

    # 1. Fetch & parse feed to validate it before creating the calendar
    try:
        detected_name, raw_events = fetch_and_parse_ics(feed_url, default_color=color)
    except ValueError as e:
        return {"error": str(e)}, 400
    except httpx.HTTPError as e:
        return {"error": f"Failed to fetch remote iCal feed: {str(e)}"}, 502
    except Exception as e:
        return {"error": f"Failed to parse iCal feed: {str(e)}"}, 400

    fallback_from_url = ""
    try:
        clean_path = feed_url.split("?")[0].rstrip("/").split("/")[-1]
        fallback_from_url = unquote(clean_path).replace(".ics", "")
    except Exception:
        pass

    calendar_name = (custom_name or "").strip() or detected_name or fallback_from_url or "Imported Calendar"

    # 2. Tag source based on provider URL
    source = "ics_feed"
    if "icloud.com" in feed_url.lower():
        source = "apple"
    elif "google.com" in feed_url.lower():
        source = "google"

    # 3. Create the calendar record
    now_iso = datetime.now(timezone.utc).isoformat()
    new_calendar_data = {
        "user_id": user_id,
        "name": calendar_name,
        "source": source,
        "sync_url": feed_url,
        "last_synced_at": now_iso
    }

    try:
        res = supabase.table("calendars").insert(new_calendar_data).execute()
        created_calendar = res.data[0]
    except Exception as e:
        return handle_db_error(e)

    # 4. Upsert imported events
    cal_id = created_calendar["id"]
    events_to_upsert = [{**ev, "calendar_id": cal_id} for ev in raw_events]
    if events_to_upsert:
        chunk_size = 100
        try:
            for i in range(0, len(events_to_upsert), chunk_size):
                chunk = events_to_upsert[i:i + chunk_size]
                supabase.table("events").upsert(
                    chunk,
                    on_conflict="calendar_id,external_id"
                ).execute()
        except Exception as e:
            try:
                supabase.table("calendars").delete().eq("id", cal_id).execute()
            except Exception:
                pass
            return handle_db_error(e)

    return {
        "message": "Calendar imported successfully",
        "calendar": created_calendar,
        "imported_events_count": len(events_to_upsert)
    }, 201


@calendars.post('/<calendar_id>/sync')
@auth_required
def sync_calendar(calendar_id):
    """
    Re-syncs an imported calendar from its stored sync_url.
    Updates existing events and inserts new ones without creating duplicates.
    """
    user_id = g.current_user.id
    calendar = fetch_owned_calendar(calendar_id, user_id)
    if not calendar:
        return {"error": "Calendar not found"}, 404

    sync_url = calendar.get("sync_url")
    if not sync_url:
        return {"error": "This calendar does not have an external sync_url configured"}, 400

    try:
        _, count = sync_calendar_events(calendar_id, sync_url)
    except httpx.HTTPError as e:
        return {"error": f"Failed to reach external calendar feed: {str(e)}"}, 502
    except Exception as e:
        return handle_db_error(e)

    updated = fetch_owned_calendar(calendar_id, user_id)
    return {
        "message": "Calendar synced successfully",
        "calendar": updated,
        "synced_events_count": count
    }, 200
