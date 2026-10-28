import re
from flask import Blueprint, request, g
from helpers import (
    supabase,
    auth_required,
    is_uuid,
    are_friends,
    sanitize_event_for_viewer,
    handle_db_error,
)

users = Blueprint("users", __name__)

@users.get('/')
@auth_required
def search_users():
    """
    Search for users by username or display name.
    
    Query Params:
        - q: The search term (e.g., /users?q=alice)
        - limit: Maximum results to return (default 20, max 50)
    """
    q = request.args.get("q", "").strip()
    limit_raw = request.args.get("limit", 20)

    try:
        limit = int(limit_raw)
        limit = max(1, min(limit, 50))
    except (ValueError, TypeError):
        limit = 20

    query = (
        supabase.table("profiles")
        .select("id, username, name")
        .neq("id", g.current_user.id)
    )

    if q:
        clean_q = re.sub(r'[,()"]', '', q)
        if clean_q:
            query = query.or_(f"username.ilike.%{clean_q}%,name.ilike.%{clean_q}%")
        else:
            return {"users": []}, 200

    try:
        result = query.order("username").limit(limit).execute()
    except Exception as e:
        return handle_db_error(e)

    return {"users": result.data or []}, 200

@users.get('/<user_id>')
@auth_required
def get_user_profile(user_id):
    """
    Fetch the public profile of a specific user by ID.
    Used when tapping on a user's card in search results.
    """
    if not is_uuid(user_id):
        return {"error": "Invalid user ID"}, 400

    try:
        result = (
            supabase.table("profiles")
            .select("id, username, name, created_at")
            .eq("id", user_id)
            .limit(1)
            .execute()
        )
    except Exception as e:
        return handle_db_error(e)

    if not result.data:
        return {"error": "User not found"}, 404

    return {"user": result.data[0]}, 200


@users.get('/<user_id>/availability')
@auth_required
def get_user_availability(user_id):
    """
    Fetch a user's availability / schedule blocks, sanitized according to their
    calendar default_privacy and individual event privacy_level settings.
    Requires friendship with the target user (or viewing one's own availability).
    
    Query Params:
        - start: ISO 8601 timestamp string (e.g., 2026-10-27T00:00:00Z)
        - end: ISO 8601 timestamp string
    """
    if not is_uuid(user_id):
        return {"error": "Invalid user ID"}, 400

    viewer_id = g.current_user.id
    is_self = str(viewer_id) == str(user_id)

    # Permission check: must be viewing self or an accepted friend
    if not is_self and not are_friends(viewer_id, user_id):
        return {
            "error": "Permission denied: you must be friends with this user to view their availability"
        }, 403

    query = (
        supabase.table("events")
        .select("*, calendars!inner(id, name, user_id, group_id, default_privacy, visibility)")
        .eq("calendars.user_id", user_id)
    )

    if not is_self:
        # Exclude calendars that are explicitly set to private
        query = query.neq("calendars.default_privacy", "private")

    start = request.args.get('start')
    end = request.args.get('end')
    if start:
        query = query.gte("start_time", start)
    if end:
        query = query.lt("start_time", end)

    try:
        result = query.order("start_time").execute()
    except Exception as e:
        return handle_db_error(e)

    # Server-side sanitization: apply 'details', 'category', 'busy', or filter out 'private'
    sanitized_events = [
        sanitized for ev in result.data
        if (sanitized := sanitize_event_for_viewer(ev, viewer_id)) is not None
    ]

    return {
        "user_id": user_id,
        "availability": sanitized_events,
        "count": len(sanitized_events),
    }, 200
