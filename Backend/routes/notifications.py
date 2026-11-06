from flask import Blueprint, request, g
from helpers import auth_required

notifications = Blueprint("notifications", __name__)

# ==============================================================================
# In-App Notifications Feed
# ==============================================================================

@notifications.get('/')
@auth_required
def list_notifications():
    """List in-app notifications for the current user."""
    return {"message": "Not yet Implemented"}, 501


@notifications.get('/unread-count')
@auth_required
def get_unread_count():
    """Get the count of unread notifications for badge indicators."""
    return {"message": "Not yet Implemented"}, 501


@notifications.put('/<notification_id>/read')
@auth_required
def mark_notification_as_read(notification_id):
    """Mark a specific notification as read."""
    return {"message": "Not yet Implemented"}, 501


@notifications.post('/read-all')
@auth_required
def mark_all_as_read():
    """Mark all unread notifications as read for current user."""
    return {"message": "Not yet Implemented"}, 501


@notifications.delete('/<notification_id>')
@auth_required
def delete_notification(notification_id):
    """Dismiss or delete a notification."""
    return {"message": "Not yet Implemented"}, 501


# ==============================================================================
# Device Push Tokens (Expo Push Notifications)
# ==============================================================================

@notifications.post('/push-token')
@auth_required
def register_push_token():
    """Register or update an Expo device push token."""
    return {"message": "Not yet Implemented"}, 501


@notifications.delete('/push-token')
@auth_required
def remove_push_token():
    """Unregister a device push token (on user sign out)."""
    return {"message": "Not yet Implemented"}, 501


# ==============================================================================
# Notification Preferences
# ==============================================================================

@notifications.get('/preferences')
@auth_required
def get_preferences():
    """Fetch push and email notification preferences for the current user."""
    return {"message": "Not yet Implemented"}, 501


@notifications.put('/preferences')
@auth_required
def update_preferences():
    """Update push and email notification preferences."""
    return {"message": "Not yet Implemented"}, 501


# ==============================================================================
# Development / Testing
# ==============================================================================

@notifications.post('/test')
@auth_required
def send_test_notification():
    """Send a test push and in-app notification to the current user."""
    return {"message": "Not yet Implemented"}, 501
