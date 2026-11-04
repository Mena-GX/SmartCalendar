import base64
import logging
import re
from typing import Optional, Tuple
from flask import Blueprint, request, g
from helpers import (
    supabase,
    auth_required,
    is_uuid,
    invalid_uuid,
    get_group_membership,
    are_friends,
    friend_ids,
    sanitize_event_for_viewer,
    handle_db_error,
)

logger = logging.getLogger("smart_calendar.users")

users = Blueprint("users", __name__)

MAX_AVATAR_BYTES = 5 * 1024 * 1024  # 5 MB
ALLOWED_MIME_TYPES = {
    "image/jpeg": "jpeg",
    "image/jpg": "jpeg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
}

def detect_image_type(data: bytes) -> Optional[str]:
    """
    Detect the MIME type of image data by inspecting magic byte signatures.
    Supports JPEG, PNG, GIF, and WebP.
    """
    if len(data) >= 3 and data.startswith(b'\xff\xd8\xff'):
        return "image/jpeg"
    if len(data) >= 8 and data.startswith(b'\x89PNG\r\n\x1a\n'):
        return "image/png"
    if len(data) >= 6 and (data.startswith(b'GIF87a') or data.startswith(b'GIF89a')):
        return "image/gif"
    if len(data) >= 12 and data.startswith(b'RIFF') and data[8:12] == b'WEBP':
        return "image/webp"
    return None

def extract_image_data_uri(req) -> Tuple[Optional[str], Optional[str], int]:
    """
    Extracts and validates an image from the request, returning (data_uri, error_message, status_code).
    Supports:
      1. multipart/form-data via req.files ('avatar', 'file', 'image', or any uploaded file)
      2. JSON payload with 'avatar', 'image', 'avatar_url', or 'file' containing:
         - A Base64 Data URI ('data:image/...;base64,...')
         - A raw Base64 string
         - An HTTP/HTTPS URL
      3. Raw binary request body with an image/* Content-Type
    """
    # 1. Multipart form file upload
    if req.files:
        file_obj = req.files.get("avatar") or req.files.get("file") or req.files.get("image")
        if not file_obj:
            file_obj = next(iter(req.files.values()), None)

        if file_obj:
            if not file_obj.filename:
                return None, "Uploaded file has no filename.", 400

            raw_bytes = file_obj.read()
            if not raw_bytes:
                return None, "Uploaded image file is empty.", 400
            if len(raw_bytes) > MAX_AVATAR_BYTES:
                return None, f"Image file exceeds maximum allowed size of {MAX_AVATAR_BYTES // (1024 * 1024)}MB.", 413

            detected_mime = detect_image_type(raw_bytes)
            if not detected_mime:
                declared = (file_obj.content_type or "").lower().split(";")[0].strip()
                if declared in ALLOWED_MIME_TYPES:
                    detected_mime = declared
                else:
                    return None, "Invalid image format. Allowed formats are JPEG, PNG, WebP, and GIF.", 400

            b64_str = base64.b64encode(raw_bytes).decode("utf-8")
            return f"data:{detected_mime};base64,{b64_str}", None, 200

    # 2. JSON payload
    data = req.get_json(silent=True)
    if data and isinstance(data, dict):
        img_val = data.get("avatar") or data.get("image") or data.get("avatar_url") or data.get("file")
        if img_val and isinstance(img_val, str):
            img_val = img_val.strip()
            # Already a Data URL
            if img_val.startswith("data:image/"):
                try:
                    header, b64_part = img_val.split(",", 1)
                    mime_part = header.split(";")[0].replace("data:", "").strip().lower()
                    raw_bytes = base64.b64decode(b64_part)
                except Exception:
                    return None, "Malformed Data URL or invalid Base64 encoding.", 400

                if len(raw_bytes) > MAX_AVATAR_BYTES:
                    return None, f"Image exceeds maximum allowed size of {MAX_AVATAR_BYTES // (1024 * 1024)}MB.", 413

                detected = detect_image_type(raw_bytes)
                if not detected and mime_part not in ALLOWED_MIME_TYPES:
                    return None, "Invalid image format. Allowed formats are JPEG, PNG, WebP, and GIF.", 400

                return img_val, None, 200

            # Direct HTTP/HTTPS URL
            if img_val.startswith("http://") or img_val.startswith("https://"):
                return img_val, None, 200

            # Raw Base64 string
            try:
                raw_bytes = base64.b64decode(img_val)
            except Exception:
                return None, "Invalid Base64 string provided.", 400

            if not raw_bytes:
                return None, "Image data is empty.", 400
            if len(raw_bytes) > MAX_AVATAR_BYTES:
                return None, f"Image exceeds maximum allowed size of {MAX_AVATAR_BYTES // (1024 * 1024)}MB.", 413

            detected = detect_image_type(raw_bytes) or "image/jpeg"
            return f"data:{detected};base64,{img_val}", None, 200

    # 3. Raw binary request body
    content_type = (req.content_type or "").lower().split(";")[0].strip()
    if content_type.startswith("image/"):
        raw_bytes = req.get_data()
        if not raw_bytes:
            return None, "Request body contains no image data.", 400
        if len(raw_bytes) > MAX_AVATAR_BYTES:
            return None, f"Image exceeds maximum allowed size of {MAX_AVATAR_BYTES // (1024 * 1024)}MB.", 413
        detected = detect_image_type(raw_bytes) or content_type
        if detected not in ALLOWED_MIME_TYPES:
            return None, "Invalid image format. Allowed formats are JPEG, PNG, WebP, and GIF.", 400
        b64_str = base64.b64encode(raw_bytes).decode("utf-8")
        return f"data:{detected};base64,{b64_str}", None, 200

    return None, "No image provided. Please send an image file via multipart/form-data ('avatar', 'file', or 'image') or JSON Base64 string.", 400


@users.post('/avatar')
@users.put('/avatar')
@users.post('/<user_id>/avatar')
@users.put('/<user_id>/avatar')
@auth_required
def upload_avatar(user_id=None):
    """
    Receive an image file (multipart/form-data) or Base64 string (JSON) and store it
    as the user's profile picture in the database.
    """
    # Permission check: users can only set their own avatar
    if user_id and user_id != "me" and str(user_id) != str(g.current_user.id):
        return {"error": "You can only update your own profile picture"}, 403

    current_id = g.current_user.id

    avatar_data_uri, error_msg, status_code = extract_image_data_uri(request)
    if error_msg:
        return {"error": error_msg}, status_code

    try:
        res = (
            supabase.table("profiles")
            .update({"avatar_url": avatar_data_uri})
            .eq("id", current_id)
            .execute()
        )
    except Exception as e:
        return handle_db_error(e, "update profile avatar")

    # Sync metadata to auth.users so JWT claims stay updated
    try:
        supabase.auth.admin.update_user_by_id(current_id, {"user_metadata": {"avatar_url": avatar_data_uri}})
    except Exception as e:
        logger.warning("Failed to sync user_metadata avatar_url for %s: %s", current_id, e)

    updated_profile = res.data[0] if res.data else {"id": current_id, "avatar_url": avatar_data_uri}
    return {
        "message": "Profile picture updated successfully",
        "avatar_url": avatar_data_uri,
        "profile": updated_profile
    }, 200


@users.delete('/avatar')
@users.delete('/<user_id>/avatar')
@auth_required
def delete_avatar(user_id=None):
    """
    Remove the current user's profile picture from the database.
    """
    if user_id and user_id != "me" and str(user_id) != str(g.current_user.id):
        return {"error": "You can only delete your own profile picture"}, 403

    current_id = g.current_user.id

    try:
        res = (
            supabase.table("profiles")
            .update({"avatar_url": None})
            .eq("id", current_id)
            .execute()
        )
    except Exception as e:
        return handle_db_error(e, "delete profile avatar")

    try:
        supabase.auth.admin.update_user_by_id(current_id, {"user_metadata": {"avatar_url": None}})
    except Exception as e:
        logger.warning("Failed to clear user_metadata avatar_url for %s: %s", current_id, e)

    return {"message": "Profile picture removed successfully"}, 200


@users.get('/avatar')
@users.get('/<user_id>/avatar')
@auth_required
def get_user_avatar(user_id=None):
    """
    Fetch the avatar URL/data for the specified user (or current user if /avatar or /me/avatar).
    """
    target_id = g.current_user.id if (user_id is None or user_id == "me") else user_id
    if not is_uuid(target_id):
        return invalid_uuid("user_id", target_id)

    try:
        result = (
            supabase.table("profiles")
            .select("id, username, avatar_url")
            .eq("id", target_id)
            .limit(1)
            .execute()
        )
    except Exception as e:
        return handle_db_error(e, f"select avatar for {target_id}")

    if not result.data:
        return {"error": f"user {target_id} not found"}, 404

    return {
        "user_id": target_id,
        "avatar_url": result.data[0].get("avatar_url")
    }, 200


@users.get('/')
@auth_required
def search_users():
    """
    Search for users by username or display name.
    
    Query Params:
        - q: The search term (e.g., /users?q=alice)
        - limit: Maximum results to return (default 20, max 50)
        - group_id: Optional. Limits results to the caller's accepted friends and adds
          is_member and is_invited to each result for that group.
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
        .select("id, username, name, avatar_url")
        .neq("id", g.current_user.id)
    )

    if group_id is not None:
        try:
            ids = friend_ids(g.current_user.id)
        except Exception as e:
            return handle_db_error(e, "select friends for group search")
        if not ids:
            return {"users": []}, 200
        # filter in the query so non-friends don't use up the limit
        query = query.in_("id", ids)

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
        try:
            invites = (
                supabase.table("group_invitations")
                .select("invited_user_id")
                .eq("group_id", group_id)
                .eq("status", "pending")
                .in_("invited_user_id", [u["id"] for u in found])
                .execute()
            )
        except Exception as e:
            return handle_db_error(e, "select group_invitations for search results")
        member_ids = {row["user_id"] for row in members.data or []}
        invited_ids = {row["invited_user_id"] for row in invites.data or []}
        for u in found:
            u["is_member"] = u["id"] in member_ids
            u["is_invited"] = u["id"] in invited_ids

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
            .select("id, username, name, created_at, avatar_url")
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
