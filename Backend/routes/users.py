import re
from flask import Blueprint, request, g
from helpers import (
    supabase,
    auth_required,
    is_uuid,
    invalid_uuid,
    get_group_membership,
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
        - group_id: Optional. Adds is_member to each result for that group.
          The caller must be a member of the group.
    """
    q = request.args.get("q", "").strip()
    limit_raw = request.args.get("limit", 20)
    group_id = request.args.get("group_id")

    try:
        limit = max(1, min(int(limit_raw), 50))
    except (ValueError, TypeError):
        return {"error": f"limit in query string must be an integer (values outside 1-50 are clamped), got '{limit_raw}'"}, 400

    if group_id is not None:
        if not is_uuid(group_id):
            return invalid_uuid("group_id", group_id, "query string")
        if not get_group_membership(group_id, g.current_user.id):
            return {"error": f"you must be a member of group {group_id} to search with group_id"}, 403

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
        return handle_db_error(e, "search profiles")

    found = result.data or []

    if group_id is not None and found:
        try:
            members = (
                supabase.table("group_members")
                .select("user_id")
                .eq("group_id", group_id)
                .in_("user_id", [u["id"] for u in found])
                .execute()
            )
        except Exception as e:
            return handle_db_error(e, "select group_members for search results")
        member_ids = {row["user_id"] for row in members.data or []}
        for u in found:
            u["is_member"] = u["id"] in member_ids

    return {"users": found}, 200

@users.get('/<user_id>')
@auth_required
def get_user_profile(user_id):
    """
    Fetch the public profile of a specific user by ID.
    Used when tapping on a user's card in search results.
    """
    if not is_uuid(user_id):
        return invalid_uuid("user_id", user_id)

    try:
        result = (
            supabase.table("profiles")
            .select("id, username, name, created_at")
            .eq("id", user_id)
            .limit(1)
            .execute()
        )
    except Exception as e:
        return handle_db_error(e, f"select profile {user_id}")

    if not result.data:
        return {"error": f"user {user_id} not found"}, 404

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
        return invalid_uuid("user_id", user_id)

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
