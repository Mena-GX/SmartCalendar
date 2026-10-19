import re
from flask import Blueprint, request, g
from helpers import supabase, auth_required, is_uuid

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
        return {"error": str(e)}, 400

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
        return {"error": str(e)}, 400

    if not result.data:
        return {"error": "User not found"}, 404

    return {"user": result.data[0]}, 200
