from datetime import datetime, timezone
import logging
from flask import Blueprint, request, g
from helpers import (
    supabase,
    auth_required,
    is_uuid,
    invalid_uuid,
    handle_db_error,
    dispatch_notification,
)

logger = logging.getLogger("smart_calendar.notifications")
notifications = Blueprint("notifications", __name__)

# ==============================================================================
# In-App Notifications Feed
# ==============================================================================

@notifications.get('/')
@auth_required
def list_notifications():
    """List in-app notifications for the current user."""
    try:
        res = (
            supabase.table("notifications")
            .select("*")
            .eq("user_id", g.current_user.id)
            .order("created_at", desc=True)
            .limit(50)
            .execute()
        )
        return {"notifications": res.data or []}, 200
    except Exception as e:
        return handle_db_error(e, "fetch notifications")


@notifications.get('/unread-count')
@auth_required
def get_unread_count():
    """Get the count of unread notifications for badge indicators."""
    try:
        res = (
            supabase.table("notifications")
            .select("id", count="exact")
            .eq("user_id", g.current_user.id)
            .eq("is_read", False)
            .execute()
        )
        return {"unread_count": res.count or 0}, 200
    except Exception as e:
        return handle_db_error(e, "fetch unread count")


@notifications.put('/<notification_id>/read')
@auth_required
def mark_notification_as_read(notification_id):
    """Mark a specific notification as read."""
    if not is_uuid(notification_id):
        return invalid_uuid("notification_id", notification_id)
    try:
        res = (
            supabase.table("notifications")
            .update({"is_read": True})
            .eq("id", notification_id)
            .eq("user_id", g.current_user.id)
            .execute()
        )
        return {"notification": res.data[0] if res.data else None}, 200
    except Exception as e:
        return handle_db_error(e, "mark notification as read")


@notifications.post('/read-all')
@auth_required
def mark_all_as_read():
    """Mark all unread notifications as read for current user."""
    try:
        supabase.table("notifications").update({"is_read": True}).eq("user_id", g.current_user.id).eq("is_read", False).execute()
        return {"message": "All notifications marked as read"}, 200
    except Exception as e:
        return handle_db_error(e, "mark all notifications as read")


@notifications.delete('/<notification_id>')
@auth_required
def delete_notification(notification_id):
    """Dismiss or delete a notification."""
    if not is_uuid(notification_id):
        return invalid_uuid("notification_id", notification_id)
    try:
        supabase.table("notifications").delete().eq("id", notification_id).eq("user_id", g.current_user.id).execute()
        return "", 204
    except Exception as e:
        return handle_db_error(e, "delete notification")


# ==============================================================================
# Device Push Tokens (Expo Push Notifications)
# ==============================================================================

@notifications.post('/push-token')
@auth_required
def register_push_token():
    """Register or update an Expo device push token."""
    body = request.get_json(silent=True) or {}
    token = (body.get("token") or "").strip()
    if not token:
        return {"error": "token is required"}, 400

    platform = body.get("device_platform", "ios")
    if platform not in ("ios", "android", "web"):
        platform = "ios"

    try:
        res = supabase.table("push_tokens").upsert(
            {
                "user_id": g.current_user.id,
                "token": token,
                "device_platform": platform,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            },
            on_conflict="user_id,token",
        ).execute()
        return {"message": "Push token registered successfully", "token": res.data[0] if res.data else None}, 200
    except Exception as e:
        return handle_db_error(e, "register push token")


@notifications.delete('/push-token')
@auth_required
def remove_push_token():
    """Unregister a device push token (on user sign out)."""
    body = request.get_json(silent=True) or {}
    token = (body.get("token") or "").strip()
    try:
        query = supabase.table("push_tokens").delete().eq("user_id", g.current_user.id)
        if token:
            query = query.eq("token", token)
        query.execute()
        return "", 204
    except Exception as e:
        return handle_db_error(e, "remove push token")


# ==============================================================================
# Notification Preferences
# ==============================================================================

PREFERENCE_FIELDS = (
    "push_enabled",
    "email_enabled",
    "notify_group_events",
    "notify_friend_requests",
    "notify_group_invites",
    "notify_event_invites",
)


def default_preferences(user_id):
    # mirrors the column defaults in schema.sql, since rows are only created on first save
    return {"user_id": user_id, **{field: True for field in PREFERENCE_FIELDS}, "updated_at": None}


@notifications.get('/preferences')
@auth_required
def get_preferences():
    """Fetch push and email notification preferences for the current user."""
    user_id = g.current_user.id
    try:
        res = (
            supabase.table("notification_preferences")
            .select("*")
            .eq("user_id", user_id)
            .limit(1)
            .execute()
        )
    except Exception as e:
        return handle_db_error(e, "select notification_preferences")
    return {"preferences": res.data[0] if res.data else default_preferences(user_id)}, 200


@notifications.put('/preferences')
@auth_required
def update_preferences():
    """Update push and email notification preferences."""
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return {"error": "request body must be a JSON object"}, 400

    unknown = [key for key in body if key not in PREFERENCE_FIELDS]
    if unknown:
        return {"error": f"request body has unknown field '{unknown[0]}', expected one of {', '.join(PREFERENCE_FIELDS)}"}, 400

    changes = {}
    for field in PREFERENCE_FIELDS:
        if field in body:
            value = body[field]
            if not isinstance(value, bool):
                return {"error": f"{field} in request body must be a boolean, got {type(value).__name__} {value!r}"}, 400
            changes[field] = value
    if not changes:
        return {"error": f"request body must include at least one of {', '.join(PREFERENCE_FIELDS)}"}, 400

    user_id = g.current_user.id
    try:
        res = (
            supabase.table("notification_preferences")
            .upsert(
                {"user_id": user_id, **changes, "updated_at": datetime.now(timezone.utc).isoformat()},
                on_conflict="user_id",
            )
            .execute()
        )
    except Exception as e:
        return handle_db_error(e, "upsert notification_preferences")
    return {"preferences": res.data[0] if res.data else {**default_preferences(user_id), **changes}}, 200


# ==============================================================================
# Development / Testing
# ==============================================================================

@notifications.post('/test')
@auth_required
def send_test_notification():
    """Send a test push and in-app notification to the current user."""
    body = request.get_json(silent=True) or {}
    title = body.get("title", "SmartCalendar Test")
    message = body.get("message", "This is a test notification from SmartCalendar!")
    notification_type = body.get("type", "general")

    # Allow testing a push token directly via payload if provided
    custom_push_token = (body.get("push_token") or body.get("token") or "").strip()
    if custom_push_token:
        try:
            supabase.table("push_tokens").upsert(
                {
                    "user_id": g.current_user.id,
                    "token": custom_push_token,
                    "device_platform": body.get("device_platform", "ios"),
                    "updated_at": datetime.now(timezone.utc).isoformat(),
                },
                on_conflict="user_id,token",
            ).execute()
        except Exception as e:
            logger.warning("Failed to upsert test push token: %s", e)

    try:
        result = dispatch_notification(
            recipient_user_ids=g.current_user.id,
            notification_type=notification_type,
            message=message,
            title=title,
            actor_id=None,  # Do not pass actor_id so it doesn't self-filter
            data={"is_test": True, **(body.get("data") or {})},
        )
        return {
            "message": "Test notification dispatched successfully",
            "result": result,
        }, 200
    except Exception as e:
        return handle_db_error(e, "send test notification")
