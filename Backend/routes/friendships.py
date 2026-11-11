import logging

from flask import Blueprint, request, g
from helpers import supabase, auth_required, is_uuid, fetch_friendship, handle_db_error, dispatch_notification

logger = logging.getLogger("smart_calendar.friendships")
friendships = Blueprint("friendships", __name__)


def notify_friendship(recipient_id, accepted, friendship_id):
    """Notify recipient that the current user sent or accepted a friend request."""
    # the friendship change already happened, so a notification failure must not fail the request
    try:
        actor_id = g.current_user.id
        profile = supabase.table("profiles").select("name, username").eq("id", actor_id).limit(1).execute()
        row = profile.data[0] if profile.data else {}
        actor_name = row.get("name") or row.get("username") or "Someone"
        if accepted:
            notification_type, title, message = "friend_request_accepted", "Friend Request Accepted", f"{actor_name} accepted your friend request"
        else:
            notification_type, title, message = "friend_request_received", "Friend Request", f"{actor_name} sent you a friend request"
        dispatch_notification(
            recipient_id,
            notification_type,
            message,
            title=title,
            actor_id=actor_id,
            data={"friendship_id": friendship_id},
        )
    except Exception as e:
        logger.warning("Failed to notify %s about friendship %s: %s", recipient_id, friendship_id, e)


def clear_request_notification(friendship_id):
    """Remove the friend request notification once the request is declined or gone."""
    try:
        supabase.table("notifications").delete().eq("type", "friend_request_received").filter("data->>friendship_id", "eq", str(friendship_id)).execute()
    except Exception as e:
        logger.warning("Failed to clean up request notification for friendship %s: %s", friendship_id, e)

@friendships.get('/')
@auth_required
def get_friends():
    """List all accepted friends of the current user, including friend profiles."""
    user_id = g.current_user.id
    try:
        res = (
            supabase.table("friendships")
            .select("id, sender_id, receiver_id, status, created_at, sender:profiles!sender_id(id, name, username, avatar_url), receiver:profiles!receiver_id(id, name, username, avatar_url)")
            .eq("status", "accepted")
            .or_(f"sender_id.eq.{user_id},receiver_id.eq.{user_id}")
            .order("created_at", desc=True)
            .execute()
        )
    except Exception as e:
        return handle_db_error(e, "select friends")

    friendships_data = []
    for row in res.data or []:
        is_sender = str(row.get("sender_id")) == str(user_id)
        friend_profile = row.get("receiver") if is_sender else row.get("sender")
        friendships_data.append({
            "id": row["id"],
            "friendship_id": row["id"],
            "sender_id": row["sender_id"],
            "receiver_id": row["receiver_id"],
            "status": row["status"],
            "created_at": row.get("created_at"),
            "friend": friend_profile or {},
        })

    return {"friendships": friendships_data}, 200

@friendships.get('/requests')
@auth_required
def get_friend_requests():
    """List pending friend requests (incoming and/or outgoing) with user profiles."""
    user_id = g.current_user.id
    req_type = request.args.get("type", "all").lower()

    query = (
        supabase.table("friendships")
        .select("id, sender_id, receiver_id, status, created_at, sender:profiles!sender_id(id, name, username, avatar_url), receiver:profiles!receiver_id(id, name, username, avatar_url)")
        .eq("status", "pending")
    )

    if req_type == "incoming":
        query = query.eq("receiver_id", user_id)
    elif req_type == "outgoing":
        query = query.eq("sender_id", user_id)
    else:
        query = query.or_(f"sender_id.eq.{user_id},receiver_id.eq.{user_id}")

    try:
        res = query.order("created_at", desc=True).execute()
    except Exception as e:
        return handle_db_error(e, "select friend requests")

    requests_data = []
    for row in res.data or []:
        is_sender = str(row.get("sender_id")) == str(user_id)
        other_profile = row.get("receiver") if is_sender else row.get("sender")
        requests_data.append({
            **row,
            "friend": other_profile or {},
            "sender": row.get("sender") or {},
            "receiver": row.get("receiver") or {},
        })

    return {"friendships": requests_data}, 200


@friendships.post('/')
@auth_required
def send_friend_request():
    """Send a new friend request or establish friendship with another user."""
    data = request.get_json(silent=True) or {}
    receiver_id = data.get("receiver_id")
    if not receiver_id:
        return {"error": "Recipient ID is required"}, 400

    if not is_uuid(receiver_id):
        return {"error": "Invalid recipient ID format"}, 400

    user_id = g.current_user.id
    if str(user_id) == str(receiver_id):
        return {"error": "You cannot friend yourself"}, 400

    status = data.get("status", "pending")
    if status not in ("pending", "accepted"):
        status = "pending"

    # Check if a friendship already exists between these two users
    try:
        existing = (
            supabase.table("friendships")
            .select("id, sender_id, receiver_id, status")
            .or_(
                f"and(sender_id.eq.{user_id},receiver_id.eq.{receiver_id}),"
                f"and(sender_id.eq.{receiver_id},receiver_id.eq.{user_id})"
            )
            .limit(1)
            .execute()
        )
        if existing.data:
            existing_row = existing.data[0]
            if existing_row["status"] == "accepted":
                return {
                    "friendship": existing_row,
                    "message": "Already friends",
                }, 200
            elif str(existing_row["sender_id"]) == str(receiver_id):
                # Reciprocal request: other user had already requested friendship with current user,
                # so this mutually confirms/accepts it!
                updated = (
                    supabase.table("friendships")
                    .update({"status": "accepted"})
                    .eq("id", existing_row["id"])
                    .execute()
                )
                notify_friendship(receiver_id, True, existing_row["id"])
                return {
                    "friendship": updated.data[0] if updated.data else {**existing_row, "status": "accepted"},
                    "message": "Friendship accepted successfully",
                }, 200
            elif existing_row["status"] == "rejected":
                # Reactivate a previously rejected request
                updated = (
                    supabase.table("friendships")
                    .update({
                        "sender_id": user_id,
                        "receiver_id": receiver_id,
                        "status": status,
                    })
                    .eq("id", existing_row["id"])
                    .execute()
                )
                notify_friendship(receiver_id, status == "accepted", existing_row["id"])
                return {
                    "friendship": updated.data[0] if updated.data else {**existing_row, "sender_id": user_id, "receiver_id": receiver_id, "status": status},
                    "message": "Friend request sent",
                }, 200
            else:
                return {
                    "friendship": existing_row,
                    "message": "Friend request already sent",
                }, 200
    except Exception as e:
        pass

    new_friend_request = {
        "sender_id": user_id,
        "receiver_id": receiver_id,
        "status": status,
    }

    try:
        res = supabase.table("friendships").insert(new_friend_request).execute()
    except Exception as e:
        return handle_db_error(e, "create friendship")

    if not res.data:
        return {"error": "Failed to send friend request"}, 500

    created_friendship_request = res.data[0]
    notify_friendship(receiver_id, status == "accepted", created_friendship_request["id"])
    return {
        "friendship": created_friendship_request,
        "message": "Friendship created successfully",
    }, 201

@friendships.put('/<friendship_id>')
@auth_required
def respond_to_friend_request(friendship_id):
    """Accept or reject a received friend request."""
    if not is_uuid(friendship_id):
        return {"error": "Invalid friendship id"}, 400

    data = request.get_json(silent=True) or {}
    accept_or_deny = data.get("accepted")
    if not isinstance(accept_or_deny, bool):
        return {"error": "Accepted must be a boolean"}, 400

    user_id = g.current_user.id
    try:
        friendship = fetch_friendship(friendship_id)
    except Exception as e:
        return handle_db_error(e, "fetch friendship")

    if not friendship:
        return {"error": "Friendship not found"}, 404

    if str(friendship.get("receiver_id")) != str(user_id):
        return {"error": "User is not the receiver of this request"}, 403

    if friendship.get("status") != "pending":
        return {"error": "Request is not pending."}, 400

    status_string = "accepted" if accept_or_deny else "rejected"

    try:
        res = supabase.table("friendships").update({"status": status_string}).eq("id", friendship_id).execute()
    except Exception as e:
        return handle_db_error(e, "update friendship")

    if accept_or_deny:
        notify_friendship(friendship["sender_id"], True, friendship_id)
    else:
        clear_request_notification(friendship_id)

    return {
        "friendship": res.data[0] if res.data else {**friendship, "status": status_string},
        "message": "Friendship " + status_string
    }, 200

@friendships.delete('/<friendship_id>')
@auth_required
def remove_friendship(friendship_id):
    """Unfriend a user or cancel a sent friend request (accepts friendship ID or friend user ID)."""
    if not is_uuid(friendship_id):
        return {"error": "Invalid friendship id"}, 400

    user_id = g.current_user.id
    try:
        friendship = fetch_friendship(friendship_id)
    except Exception:
        friendship = None

    if not friendship:
        # Check if friendship_id was passed as the friend's user_id
        try:
            res = (
                supabase.table("friendships")
                .select("id, sender_id, receiver_id, status, created_at")
                .or_(
                    f"and(sender_id.eq.{user_id},receiver_id.eq.{friendship_id}),"
                    f"and(sender_id.eq.{friendship_id},receiver_id.eq.{user_id})"
                )
                .limit(1)
                .execute()
            )
            if res.data:
                friendship = res.data[0]
                friendship_id = friendship["id"]
        except Exception as e:
            return handle_db_error(e, "find friendship")

    if not friendship:
        return {"error": "Friendship not found"}, 404

    is_sender = (str(friendship.get("sender_id")) == str(user_id))
    is_receiver = (str(friendship.get("receiver_id")) == str(user_id))
    if not (is_sender or is_receiver):
        return {"error": "Forbidden: You are not a member of this request"}, 403

    try:
        supabase.table("friendships").delete().eq("id", friendship_id).execute()
    except Exception as e:
        return handle_db_error(e, "delete friendship")

    if friendship.get("status") == "pending":
        clear_request_notification(friendship_id)

    return {"message": "Friendship deleted successfully"}, 200

@friendships.get('/status/<user_id>')
@auth_required
def get_friendship_status(user_id):
    """Check the friendship status between the current user and a target user."""
    if not is_uuid(user_id):
        return {"error": "Invalid user id"}, 400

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
        return handle_db_error(e, "get friendship status")

    friendship = res.data[0] if res.data else None
    return {
        "status": friendship["status"] if friendship else "none",
        "friendship": friendship,
    }, 200
