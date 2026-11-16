from datetime import datetime
from functools import wraps
import logging
import os
import re
from typing import Optional, Dict, Any, List, Tuple, Union
from uuid import UUID
from dotenv import load_dotenv
from flask import request, g
import httpx
from supabase import Client, ClientOptions, create_client, PostgrestAPIError, AuthApiError

load_dotenv(override=True)

logger = logging.getLogger("smart_calendar.helpers")

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_SECRET_KEY = os.getenv("SUPABASE_SECRET_KEY")

EXPO_REDIRECT_URL = os.getenv("EXPO_REDIRECT_URL") or "smartcalendar://auth/callback"

supabase: Client = create_client(SUPABASE_URL, SUPABASE_SECRET_KEY)

PERSONAL_CALENDAR_NAME = "Personal"

def new_auth_client() -> Client:
    # signing in swaps a client's auth header to the user's token,
    # so sign-ins never touch the shared admin client
    return create_client(
        SUPABASE_URL,
        SUPABASE_SECRET_KEY,
        options=ClientOptions(persist_session=False, auto_refresh_token=False),
    )

def get_personal_calendar_id(user_id):
    existing = (
        supabase.table("calendars")
        .select("id")
        .eq("user_id", user_id)
        .eq("name", PERSONAL_CALENDAR_NAME)
        .limit(1)
        .execute()
    )
    if existing.data:
        return existing.data[0]["id"]
    created = (
        supabase.table("calendars")
        .insert({"user_id": user_id, "name": PERSONAL_CALENDAR_NAME})
        .execute()
    )
    return created.data[0]["id"]

def auth_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        auth_header = request.headers.get("Authorization")
        if not auth_header or not auth_header.startswith("Bearer "):
            return {"error": "Missing or invalid authorization header"}, 401
        jwt_token = auth_header.split()[1]
        try:
            user_response = supabase.auth.get_user(jwt_token)
            g.current_user = user_response.user
            g.access_token = jwt_token
        except Exception as e:
            return {"error": "Invalid or expired token", "details": str(e)}, 401

        return f(*args, **kwargs)
    return decorated_function

def is_uuid(value):
    try:
        UUID(str(value))
        return True
    except ValueError:
        return False

def invalid_uuid(name, value, where="URL"):
    """Returns a 400 response naming the bad id, where it was sent, and what was received."""
    return {"error": f"{name} in {where} must be a UUID, got '{value}'"}, 400

def fetch_owned_calendar(calendar_id, user_id):
    """Fetches a calendar row if owned by user_id, else returns None."""
    if not is_uuid(calendar_id):
        return None
    result = (
        supabase.table("calendars")
        .select("*")
        .eq("id", calendar_id)
        .eq("user_id", user_id)
        .limit(1)
        .execute()
    )
    return result.data[0] if result.data else None

def owns_calendar(calendar_id, user_id):
    """Returns True if the calendar exists and is owned by user_id, else False."""
    return bool(fetch_owned_calendar(calendar_id, user_id))

HEX_COLOR = re.compile(r"^#[0-9A-Fa-f]{6}$")

def parse_time(value):
    """Parses an ISO 8601 timestamp string and ensures it is timezone-aware."""
    if not isinstance(value, str):
        return None
    text = value.strip()
    # Python < 3.11 can't parse a trailing "Z", which JavaScript's toISOString() sends
    if text[-1:] in ("Z", "z"):
        text = text[:-1] + "+00:00"
    # Python < 3.11 only accepts 3 or 6 fractional digits, but Postgres trims trailing zeros
    text = re.sub(r"\.(\d+)", lambda m: "." + m.group(1)[:6].ljust(6, "0"), text, count=1)
    try:
        parsed = datetime.fromisoformat(text)
    except ValueError:
        return None
    # Naive times are ambiguous and can't be compared with aware ones
    return parsed if parsed.tzinfo else None

def fetch_group(group_id):
    """Fetches a group row by ID, or None if invalid or not found."""
    if not is_uuid(group_id):
        return None
    res = (
        supabase.table("groups")
        .select("id, created_by, name, description, created_at")
        .eq("id", group_id)
        .limit(1)
        .execute()
    )
    return res.data[0] if res.data else None



def get_group_membership(group_id, user_id):
    """Fetches a membership row for a given group and user, or None."""
    if not is_uuid(group_id) or not is_uuid(user_id):
        return None
    res = (
        supabase.table("group_members")
        .select("group_id, user_id, role, joined_at, is_favorite")
        .eq("group_id", group_id)
        .eq("user_id", user_id)
        .limit(1)
        .execute()
    )
    return res.data[0] if res.data else None


def is_group_member(group_id, user_id):
    """Returns True if user_id is a member of group_id, else False."""
    return bool(get_group_membership(group_id, user_id))


def is_group_admin(group_id, user_id):
    """Returns True if user_id is an admin of group_id, else False."""
    membership = get_group_membership(group_id, user_id)
    return bool(membership and membership.get("role") == "admin")


def hand_off_admin_groups(user_id):
    """Before an account is deleted, keep every group it administers usable."""
    admin_rows = (
        supabase.table("group_members")
        .select("group_id")
        .eq("user_id", user_id)
        .eq("role", "admin")
        .execute()
    )

    for row in admin_rows.data or []:
        group_id = row["group_id"]
        members = (
            supabase.table("group_members")
            .select("user_id, role")
            .eq("group_id", group_id)
            .order("joined_at")
            .execute()
        )
        others = [m for m in members.data or [] if m["user_id"] != user_id]

        if not others:
            supabase.table("groups").delete().eq("id", group_id).execute()
        elif not any(m["role"] == "admin" for m in others):
            (
                supabase.table("group_members")
                .update({"role": "admin"})
                .eq("group_id", group_id)
                .eq("user_id", others[0]["user_id"])
                .execute()
            )


def fetch_group_calendar(group_id):
    """Fetches the group calendar row for a given group_id, or None."""
    if not is_uuid(group_id):
        return None
    res = (
        supabase.table("calendars")
        .select("*")
        .eq("group_id", group_id)
        .limit(1)
        .execute()
    )
    return res.data[0] if res.data else None


def fetch_accessible_calendar(calendar_id, user_id):
    """
    Fetches a calendar if the user owns it directly OR if it belongs to a group
    of which the user is an active member.
    """
    if not is_uuid(calendar_id) or not is_uuid(user_id):
        return None

    # First check direct personal ownership
    owned = fetch_owned_calendar(calendar_id, user_id)
    if owned:
        return owned

    # Check if it is a group calendar accessible to this user
    res = (
        supabase.table("calendars")
        .select("*")
        .eq("id", calendar_id)
        .limit(1)
        .execute()
    )
    if not res.data:
        return None

    cal = res.data[0]
    group_id = cal.get("group_id")
    if group_id and is_group_member(group_id, user_id):
        return cal

    return None


def can_access_calendar(calendar_id, user_id):
    """Returns True if user owns the calendar or belongs to its group, else False."""
    return bool(fetch_accessible_calendar(calendar_id, user_id))


def accessible_calendar_ids(user_id):
    """ids of the user's own calendars plus the calendars of every group they belong to."""
    own = supabase.table("calendars").select("id").eq("user_id", user_id).execute()
    memberships = supabase.table("group_members").select("group_id").eq("user_id", user_id).execute()
    ids = [row["id"] for row in own.data or []]
    group_ids = [row["group_id"] for row in memberships.data or []]
    if group_ids:
        shared = supabase.table("calendars").select("id").in_("group_id", group_ids).execute()
        ids += [row["id"] for row in shared.data or []]
    return ids


PRIVACY_LEVELS = ("details", "category", "busy", "private")


def handle_db_error(e: Exception, action: Optional[str] = None) -> Tuple[Dict[str, Any], int]:
    """
    Translates database, PostgREST, and auth exceptions into accurate HTTP status codes:
    - 409 Conflict: Unique constraint violations (code 23505).
    - 404 Not Found: Foreign key target missing (code 23503) or single row missing (PGRST116).
    - 400 Bad Request: Client input/constraint errors (NOT NULL 23502, CHECK 23514, invalid syntax 22P02).
    - 403 Forbidden: Permission denied / RLS failure (code 42501).
    - 504 Gateway Timeout: Statement timeout (code 57014).
    - 4xx/5xx: Upstream AuthApiError uses e.status.
    - 500 Internal Server Error: Database connection drops, network errors, unexpected crashes.

    action (e.g. "insert into group_members") is prefixed to the message so the
    caller can see which query failed.
    """
    body, status = _translate_db_error(e, action=action)
    if action:
        body["error"] = f"failed to {action}: {body['error']}"

    try:
        g.last_db_error = {
            "action": action,
            "status": status,
            "error": body.get("error"),
            "error_type": type(e).__name__,
        }
    except Exception:
        pass

    return body, status


def _translate_db_error(e: Exception, action: Optional[str] = None) -> Tuple[Dict[str, Any], int]:
    logger.error(
        "Database error%s: %s",
        f" during {action}" if action else "",
        e,
        exc_info=True,
        extra={
            "action": action,
            "error_type": type(e).__name__,
        },
    )

    if isinstance(e, PostgrestAPIError):
        code = getattr(e, "code", "")
        message = getattr(e, "message", str(e))
        details = getattr(e, "details", None)
        err_msg = details or message

        # 409 Conflict: Unique violation
        if code == "23505":
            lowered = (err_msg or "").lower()
            if "username" in lowered:
                return {"error": "This username is already taken"}, 409
            if "email" in lowered:
                return {"error": "This email is already registered"}, 409
            return {"error": err_msg or "A record with this identifier already exists"}, 409

        # 404 Not Found: Foreign key missing target or single row missing
        if code in ("23503", "PGRST116"):
            return {"error": err_msg or "Referenced resource not found"}, 404

        # 400 Bad Request: Constraint violations, null violations, syntax
        if code in ("23502", "23514", "22P02", "22007", "22008"):
            return {"error": err_msg or "Invalid data format or constraint violation"}, 400

        # 403 Forbidden: Insufficient privilege
        if code == "42501":
            return {"error": "Permission denied"}, 403

        # 504 Gateway Timeout
        if code == "57014":
            return {"error": "Database query timed out"}, 504

        # PostgREST query parsing errors (client error)
        if isinstance(code, str) and code.startswith("PGRST"):
            return {"error": message}, 400

        # Server-side Postgres errors (42P01 undefined table, connection errors, etc.)
        return {"error": f"Database error: {message}"}, 500

    if isinstance(e, AuthApiError):
        status = getattr(e, "status", 400)
        message = getattr(e, "message", str(e))
        auth_code = getattr(e, "code", "")
        lowered = f"{message} {auth_code}".lower()

        # Map duplicate user / email / username collisions to 409 Conflict
        if status in (400, 409, 422, 500) and (
            "already registered" in lowered
            or "already exists" in lowered
            or "user_already_exists" in lowered
            or "email_exists" in lowered
            or "duplicate" in lowered
        ):
            if "username" in lowered:
                return {"error": "This username is already taken"}, 409
            return {"error": "This email is already registered"}, 409

        return {"error": message}, status

    # Catch-all for unexpected server or code exceptions: 500
    return {"error": f"Internal server error: {str(e)}"}, 500


def are_friends(user_id_1: str, user_id_2: str) -> bool:
    """Returns True if there is an accepted friendship between the two users."""
    if not is_uuid(user_id_1) or not is_uuid(user_id_2) or str(user_id_1) == str(user_id_2):
        return False
    try:
        res = (
            supabase.table("friendships")
            .select("id")
            .or_(f"and(sender_id.eq.{user_id_1},receiver_id.eq.{user_id_2}),and(sender_id.eq.{user_id_2},receiver_id.eq.{user_id_1})")
            .eq("status", "accepted")
            .limit(1)
            .execute()
        )
        return bool(res.data)
    except Exception:
        return False


def friend_ids(user_id: str) -> List[str]:
    """Returns the ids of the user's accepted friends. Raises on database errors."""
    res = (
        supabase.table("friendships")
        .select("sender_id, receiver_id")
        .eq("status", "accepted")
        .or_(f"sender_id.eq.{user_id},receiver_id.eq.{user_id}")
        .execute()
    )
    return [
        row["receiver_id"] if str(row["sender_id"]) == str(user_id) else row["sender_id"]
        for row in res.data or []
    ]


def sanitize_event_for_viewer(event: Dict[str, Any], viewer_id: str) -> Optional[Dict[str, Any]]:
    """
    Applies privacy filtering to an event based on the viewer's identity and permissions.
    - If viewer is the owner (or group admin), the full event is returned intact.
    - Otherwise, effective privacy level (event override > calendar default > 'busy') is applied:
      * 'details': Returns full event details (title, category, description, location).
      * 'category': Returns category and times; masks title to category, strips description and location.
      * 'busy': Returns 'Busy' and times; strips title, description, location, and category.
      * 'private': Returns None (event is completely omitted).
    """
    calendar = event.get("calendars") or {}
    owner_id = calendar.get("user_id")
    group_id = calendar.get("group_id")

    # 1. Full access if viewer is the calendar owner
    if owner_id and str(viewer_id) == str(owner_id):
        return event

    # 2. Full access if viewer is an admin of the group that owns the calendar
    if group_id and is_group_admin(group_id, viewer_id):
        return event

    # 3. Determine effective privacy level
    effective_privacy = event.get("privacy_level") or calendar.get("default_privacy") or "busy"
    if effective_privacy not in PRIVACY_LEVELS:
        effective_privacy = "busy"

    # 'private' events are completely hidden from non-owners
    if effective_privacy == "private":
        return None

    sanitized = {
        "id": event.get("id"),
        "calendar_id": event.get("calendar_id"),
        "start_time": event.get("start_time"),
        "end_time": event.get("end_time"),
        "all_day": event.get("all_day", False),
        "color": event.get("color", "#808080"),
        "privacy_level": effective_privacy,
        "is_restricted": effective_privacy != "details",
        "recurrence_id": event.get("recurrence_id"),
        "repeat_mode": event.get("repeat_mode", "none"),
        "calendars": {
            "name": calendar.get("name", "Calendar"),
            "user_id": owner_id,
            "group_id": group_id,
        } if calendar else None,
    }

    if effective_privacy == "details":
        sanitized["title"] = event.get("title")
        sanitized["description"] = event.get("description")
        sanitized["category"] = event.get("category")
        sanitized["location_name"] = event.get("location_name")
        sanitized["priority"] = event.get("priority", "normal")
        sanitized["recurrence_index"] = event.get("recurrence_index")
        sanitized["recurrence_settings"] = event.get("recurrence_settings")
        sanitized["recurrence_start_date"] = event.get("recurrence_start_date")
    elif effective_privacy == "category":
        category_name = event.get("category") or "General"
        sanitized["title"] = category_name
        sanitized["category"] = category_name
        sanitized["description"] = None
        sanitized["location_name"] = None
        sanitized["priority"] = "normal"
    elif effective_privacy == "busy":
        sanitized["title"] = "Busy"
        sanitized["category"] = None
        sanitized["description"] = None
        sanitized["location_name"] = None
        sanitized["priority"] = "normal"

    return sanitized



def fetch_friendship(friendship_id):
    """Fetches a friendship row by ID"""
    if not is_uuid(friendship_id):
        return None
    res = (
        supabase.table("friendships")
        .select("id, sender_id, receiver_id, status, created_at")
        .eq("id", friendship_id)
        .limit(1)
        .execute()
    )
    return res.data[0] if res.data else None


def fetch_group_invitation(invitation_id):
    """Fetches a group invitation row by ID, or None if invalid or not found."""
    if not is_uuid(invitation_id):
        return None
    res = (
        supabase.table("group_invitations")
        .select("id, group_id, invited_by, invited_user_id, invited_email, role, status, created_at")
        .eq("id", invitation_id)
        .limit(1)
        .execute()
    )
    return res.data[0] if res.data else None

EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"

NOTIFICATION_TYPE_TO_PREF: Dict[str, str] = {
    "group_event_added": "notify_group_events",
    "group_event_updated": "notify_group_events",
    "group_event_deleted": "notify_group_events",
    "friend_request_received": "notify_friend_requests",
    "friend_request_accepted": "notify_friend_requests",
    "group_invite_received": "notify_group_invites",
    "event_invite_received": "notify_event_invites",
    "event_invite_accepted": "notify_event_invites",
    "event_invite_rejected": "notify_event_invites",
}


def send_expo_push_notifications(
    messages: List[Dict[str, Any]],
) -> Dict[str, int]:
    """
    Sends push notification messages to Expo's push notification service in batches of 100.
    Automatically handles and cleans up expired / unregistered device tokens.
    """
    if not messages:
        return {"sent": 0, "errors": 0}

    headers = {
        "Accept": "application/json",
        "Accept-Encoding": "gzip, deflate",
        "Content-Type": "application/json",
    }
    expo_access_token = os.getenv("EXPO_ACCESS_TOKEN")
    if expo_access_token:
        headers["Authorization"] = f"Bearer {expo_access_token}"

    total_sent = 0
    total_errors = 0
    tokens_to_remove = set()

    chunk_size = 100
    for i in range(0, len(messages), chunk_size):
        chunk = messages[i : i + chunk_size]
        try:
            with httpx.Client(timeout=10.0) as client:
                resp = client.post(EXPO_PUSH_URL, json=chunk, headers=headers)
                resp.raise_for_status()
                data = resp.json()

            tickets = data.get("data", [])
            for idx, ticket in enumerate(tickets):
                if ticket.get("status") == "ok":
                    total_sent += 1
                else:
                    total_errors += 1
                    error_code = ticket.get("details", {}).get("error")
                    if error_code == "DeviceNotRegistered":
                        if idx < len(chunk):
                            tokens_to_remove.add(chunk[idx]["to"])
                    logger.warning("Expo push ticket error: %s", ticket)
        except Exception as e:
            logger.warning("Failed to send Expo push notification batch: %s", e)
            total_errors += len(chunk)

    if tokens_to_remove:
        try:
            supabase.table("push_tokens").delete().in_("token", list(tokens_to_remove)).execute()
            logger.info("Removed %d inactive device push token(s)", len(tokens_to_remove))
        except Exception as e:
            logger.warning("Failed to remove inactive push tokens: %s", e)

    return {"sent": total_sent, "errors": total_errors}


def dispatch_notification(
    recipient_user_ids: Union[List[str], str],
    notification_type: str,
    message: str,
    title: Optional[str] = "SmartCalendar",
    actor_id: Optional[str] = None,
    group_id: Optional[str] = None,
    event_id: Optional[str] = None,
    data: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Centralized notification dispatcher.
    1. Records in-app notification rows in public.notifications.
    2. Checks recipient notification_preferences (push_enabled and category toggle).
    3. Fetches active device push tokens from public.push_tokens.
    4. Dispatches push notifications to Expo Push API.

    Returns a summary dict: {"in_app_count": int, "push_sent": int, "push_errors": int}
    """
    # 1. Normalize and sanitize recipients
    if isinstance(recipient_user_ids, (str, UUID)):
        raw_recipients = [str(recipient_user_ids)]
    elif isinstance(recipient_user_ids, (list, tuple, set)):
        raw_recipients = [str(uid) for uid in recipient_user_ids]
    else:
        raw_recipients = []

    actor_str = str(actor_id) if actor_id and is_uuid(str(actor_id)) else None
    sanitized_group_id = str(group_id) if group_id and is_uuid(str(group_id)) else None
    sanitized_event_id = str(event_id) if event_id and is_uuid(str(event_id)) else None

    # Filter out invalid UUIDs, duplicates, and self-notifications
    valid_recipients = []
    seen = set()
    for uid in raw_recipients:
        if uid and is_uuid(uid) and uid not in seen and uid != actor_str:
            seen.add(uid)
            valid_recipients.append(uid)

    if not valid_recipients:
        return {"in_app_count": 0, "push_sent": 0, "push_errors": 0}

    # 2. Insert in-app notifications
    in_app_rows = [
        {
            "user_id": uid,
            "type": notification_type,
            "actor_id": actor_str,
            "group_id": sanitized_group_id,
            "event_id": sanitized_event_id,
            "message": message,
            "data": data or {},
            "is_read": False,
        }
        for uid in valid_recipients
    ]

    in_app_count = 0
    try:
        res = supabase.table("notifications").insert(in_app_rows).execute()
        in_app_count = len(res.data) if res.data else len(in_app_rows)
    except Exception as e:
        logger.warning("Failed to insert in-app notifications for type '%s': %s", notification_type, e)

    # 3. Check notification preferences for push delivery
    eligible_for_push = set(valid_recipients)
    try:
        prefs_res = (
            supabase.table("notification_preferences")
            .select("*")
            .in_("user_id", valid_recipients)
            .execute()
        )
        pref_col = NOTIFICATION_TYPE_TO_PREF.get(notification_type)
        for pref in (prefs_res.data or []):
            uid = str(pref.get("user_id"))
            # If master push is toggled off, skip
            if pref.get("push_enabled") is False:
                eligible_for_push.discard(uid)
                continue
            # If specific category is toggled off, skip
            if pref_col and pref.get(pref_col) is False:
                eligible_for_push.discard(uid)
    except Exception as e:
        logger.warning("Failed to check notification preferences: %s", e)

    if not eligible_for_push:
        return {"in_app_count": in_app_count, "push_sent": 0, "push_errors": 0}

    # 4. Fetch device push tokens for eligible recipients
    push_messages = []
    try:
        tokens_res = (
            supabase.table("push_tokens")
            .select("user_id, token")
            .in_("user_id", list(eligible_for_push))
            .execute()
        )
        for row in (tokens_res.data or []):
            token = (row.get("token") or "").strip()
            if not token:
                continue
            push_messages.append({
                "to": token,
                "sound": "default",
                "title": title or "SmartCalendar",
                "body": message,
                "data": {
                    **(data or {}),
                    "type": notification_type,
                    "actor_id": actor_str,
                    "group_id": sanitized_group_id,
                    "event_id": sanitized_event_id,
                },
            })
    except Exception as e:
        logger.warning("Failed to query push tokens: %s", e)

    # 5. Send Expo push notifications
    push_stats = {"sent": 0, "errors": 0}
    if push_messages:
        push_stats = send_expo_push_notifications(push_messages)

    return {
        "in_app_count": in_app_count,
        "push_sent": push_stats.get("sent", 0),
        "push_errors": push_stats.get("errors", 0),
    }