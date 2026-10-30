from flask import Blueprint, request, g
from helpers import supabase, auth_required, is_uuid, fetch_friendship

friendships = Blueprint("friendships", __name__)

@friendships.get('/')
@auth_required
def get_friends():
    """List all accepted friends of the current user."""
    user_id = g.current_user.id
    try:
        res = (
            supabase.table("friendships")
            .select("id, sender_id, receiver_id, status, created_at")
            .eq("status", "accepted")
            .or_(f"sender_id.eq.{user_id},receiver_id.eq.{user_id}")
            .order("created_at", True)
            .execute()
        )
    except Exception as e:
        return {"error":str(e)}, 500

    return {"friendships": res.data}, 200

@friendships.get('/requests')
@auth_required
def get_friend_requests():
    """List pending incoming (and optionally outgoing) friend requests."""
    user_id = g.current_user.id
    try:
        res = (
            supabase.table("friendships")
            .select("id, sender_id, receiver_id, status, created_at")
            .eq("status", "pending")
            .eq("receiver_id", user_id)
            .order("created_at", True)
            .execute()
        )
    except Exception as e:
        return {"error":str(e)}, 500

    return {"friendships": res.data}, 200


@friendships.post('/')
@auth_required
def send_friend_request():
    """Send a new friend request to another user by user_id or username."""
    data = request.get_json(silent=True) or {}
    receiver_id = data.get("receiver_id") or False
    if not receiver_id:
        return {"error":"Recipient ID is required"}, 400

    user_id = g.current_user.id

    new_friend_request = {
        "sender_id": user_id,
        "receiver_id": receiver_id,
        "status": "pending"
    }

    try:
        res = supabase.table("friendships").insert(new_friend_request).execute()
    except Exception as e:
        return {"error":str(e)}, 500

    if not res.data:
        return {"error":"Failed to send friend request"}, 500

    created_friendship_request = res.data[0]
    return {
        "friendship": {
            **created_friendship_request
        },
        "message": "Friendship created successfully",
    }, 201

@friendships.put('/<friendship_id>')
@auth_required
def respond_to_friend_request(friendship_id):
    """Accept or reject a received friend request."""
    if not is_uuid(friendship_id):
        return {"error":"Invaid friendship id"}, 400

    data = request.get_json(silent=True) or {}
    accept_or_deny = data.get("accepted")
    if not isinstance(accept_or_deny, bool):
        return {"error":"Accepted must be a boolean"}, 400

    user_id = g.current_user.id
    try:
        friendship = fetch_friendship(friendship_id)
    except Exception as e:
        return {"error":str(e)}, 500

    if not friendship:
        return {"error":"Friendship not found"}, 404

    if not friendship["receiver_id"] == user_id:
        return {"error":"User is not the receiver of this request"}, 403

    if friendship["status"] != "pending":
        return {"error":"Request is not pending."}, 400

    status_string = "accepted" if accept_or_deny else "rejected"

    try:
        res = supabase.table("friendships").update({"status": status_string}).eq("id", friendship_id).execute()
    except Exception as e:
        return {"error":str(e)}, 500

    return {
        "friendship": res.data[0] if res.data else {**friendship, "status": status_string},
        "message": "Friendship " + status_string
    }, 200

@friendships.delete('/<friendship_id>')
@auth_required
def remove_friendship(friendship_id):
    """Unfriend a user or cancel a sent friend request."""
    if not is_uuid(friendship_id):
        return {"error":"Invalid friendship id"}, 400

    try:
        friendship = fetch_friendship(friendship_id)
    except Exception as e:
        return {"error":str(e)}, 500

    if not friendship:
        return {"error": "Friendship not found"}, 404

    is_sender = (friendship.get("sender_id") == g.current_user.id)
    is_receiver = (friendship.get("receiver_id") == g.current_user.id)
    if not (is_sender or is_receiver):
        return {"error":"Forbidden: You are not a member of this request"}, 403

    try:
        supabase.table("friendships").delete().eq("id", friendship_id).execute()
    except Exception as e:
        return {"error":str(e)}, 500

    return {"message":"Friendship deleted successfully"}, 200

@friendships.get('/status/<user_id>')
@auth_required
def get_friendship_status(user_id):
    """Check the friendship status between the current user and a target user."""
    if not is_uuid(user_id):
        return {"error":"Invalid user id"}, 400

    current_user_id = g.current_user.id
    try:
        res = (
            supabase.table("friendships")
            .select("id, sender_id, receiver_id, status, created_at")
            .or_(
                f"and(sender_id.eq.{current_user_id},receiver_id.eq.{user_id}),"
                f"and(sender_id.eq.{user_id},receiver_id.eq.{current_user_id})"
            )
            .limit(1)
            .execute()
        )
    except Exception as e:
        return {"error": str(e)}, 500

    friendship = res.data[0] if res.data else None
    return {
        "status": friendship["status"] if friendship else "none",
        "friendship": friendship,
    }, 200
