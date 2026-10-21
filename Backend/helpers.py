from datetime import datetime
from functools import wraps
import os
import re
from uuid import UUID
from dotenv import load_dotenv
from flask import request, g
from supabase import Client, ClientOptions, create_client

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_SECRET_KEY = os.getenv("SUPABASE_SECRET_KEY")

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
    try:
        parsed = datetime.fromisoformat(value)
    except (TypeError, ValueError):
        return None
    # Naive times are ambiguous and can't be compared with aware ones
    return parsed if parsed.tzinfo else None

def fetch_group(group_id):
    """Fetches a group row by ID, or None if invalid or not found."""
    if not is_uuid(group_id):
        return None
    res = (
        supabase.table("groups")
        .select("id, created_by, name, created_at")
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
        .select("group_id, user_id, role, joined_at")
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

