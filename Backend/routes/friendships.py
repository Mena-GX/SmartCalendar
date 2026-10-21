from flask import Blueprint, request, g
from helpers import supabase, auth_required, is_uuid

friendships = Blueprint("friendships", __name__)

@friendships.get('/')
@auth_required
def get_friends():
    """List all accepted friends of the current user."""
    pass

@friendships.get('/requests')
@auth_required
def get_friend_requests():
    """List pending incoming (and optionally outgoing) friend requests."""
    pass

@friendships.post('/')
@auth_required
def send_friend_request():
    """Send a new friend request to another user by user_id or username."""
    pass

@friendships.put('/<friendship_id>')
@auth_required
def respond_to_friend_request(friendship_id):
    """Accept or reject a received friend request."""
    pass

@friendships.delete('/<friendship_id>')
@auth_required
def remove_friendship(friendship_id):
    """Unfriend a user or cancel a sent friend request."""
    pass

@friendships.get('/status/<user_id>')
@auth_required
def get_friendship_status(user_id):
    """Check the friendship status between the current user and a target user."""
    pass
