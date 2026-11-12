from datetime import datetime, timezone
import logging
from flask import Blueprint, request, g
from helpers import (
    supabase,
    auth_required,
    is_uuid,
    invalid_uuid,
    fetch_group,
    get_group_membership,
    is_group_admin,
    fetch_group_calendar,
    are_friends,
    fetch_group_invitation,
    handle_db_error,
    dispatch_notification,
)
from email_service import send_group_invite_email

logger = logging.getLogger("smart_calendar.groups")

groups = Blueprint('groups', __name__)

ROLES = ("admin", "member")
MEMBER_SELECT = "group_id, user_id, role, joined_at, profiles(username, name)"


def load_group(group_id):
    """Returns (group, None) or (None, error response) for a group id taken from the URL."""
    if not is_uuid(group_id):
        return None, invalid_uuid("group_id", group_id)
    group = fetch_group(group_id)
    if not group:
        return None, ({"error": f"group {group_id} not found"}, 404)
    return group, None


def not_member(group_id, action):
    return {"error": f"you must be a member of group {group_id} to {action}"}, 403


def not_admin(group_id, action):
    return {"error": f"you must be an admin of group {group_id} to {action}"}, 403


def favorite_target_missing(group_id):
    # only runs on failure, to tell a missing group apart from a non-member
    _, error = load_group(group_id)
    return error or not_member(group_id, "favorite it")


def json_body():
    """Returns (data, None) or (None, error response) when the body isn't a JSON object."""
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return None, ({"error": "request body must be a JSON object sent with Content-Type: application/json"}, 400)
    return data, None


def clean_description(value):
    """Returns (description, None) or (None, error message); blank strings become null."""
    if value is None:
        return None, None
    if not isinstance(value, str):
        return None, f"description in request body must be a string, got {type(value).__name__}"
    return value.strip() or None, None


def format_member(row):
    profile = row.get("profiles") or {}
    return {
        "user_id": row["user_id"],
        "role": row["role"],
        "joined_at": row.get("joined_at"),
        "username": profile.get("username"),
        "name": profile.get("name"),
    }


def count_admins(group_id):
    res = (
        supabase.table("group_members")
        .select("user_id")
        .eq("group_id", group_id)
        .eq("role", "admin")
        .execute()
    )
    return len(res.data or [])


@groups.get("/")
@auth_required
def get_groups():
    """List all groups the current user belongs to, with each group's calendar and members."""
    user_id = g.current_user.id
    try:
        res = (
            supabase.table("groups")
            .select("id, name, description, created_by, created_at, group_members!inner(role, joined_at, is_favorite)")
            .eq("group_members.user_id", user_id)
            .order("created_at", desc=True)
            .execute()
        )
    except Exception as e:
        return handle_db_error(e, "select groups for the current user")

    raw_groups = res.data or []
    group_ids = [row["id"] for row in raw_groups]

    # one query each for calendars and members instead of one per group
    calendars_by_group = {}
    members_by_group = {gid: [] for gid in group_ids}
    if group_ids:
        try:
            cal_res = (
                supabase.table("calendars")
                .select("id, name, group_id")
                .in_("group_id", group_ids)
                .execute()
            )
        except Exception as e:
            return handle_db_error(e, "select group calendars")
        for c in cal_res.data or []:
            calendars_by_group[c["group_id"]] = c

        try:
            mem_res = (
                supabase.table("group_members")
                .select(MEMBER_SELECT)
                .in_("group_id", group_ids)
                .order("joined_at")
                .execute()
            )
        except Exception as e:
            return handle_db_error(e, "select group_members")
        for row in mem_res.data or []:
            members_by_group[row["group_id"]].append(format_member(row))

    groups_data = []
    for row in raw_groups:
        memberships = row.get("group_members") or []
        membership = memberships[0] if memberships else {}
        cal = calendars_by_group.get(row["id"])
        groups_data.append({
            "id": row["id"],
            "name": row["name"],
            "description": row.get("description"),
            "created_by": row["created_by"],
            "created_at": row["created_at"],
            "role": membership.get("role", "member"),
            "joined_at": membership.get("joined_at"),
            "is_favorite": membership.get("is_favorite", False),
            "calendar_id": cal["id"] if cal else None,
            "calendar": cal,
            "members": members_by_group.get(row["id"], []),
        })

    return {"groups": groups_data}, 200


@groups.post("/")
@auth_required
def create_group():
    """Create a new group (creator is automatically assigned admin role and a group calendar is created)."""
    data, error = json_body()
    if error:
        return error

    name = data.get("name")
    if not isinstance(name, str) or not name.strip():
        return {"error": "name in request body is required and cannot be blank"}, 400
    description, error = clean_description(data.get("description"))
    if error:
        return {"error": error}, 400

    user_id = g.current_user.id
    new_group = {
        "name": name.strip(),
        "created_by": user_id,
    }
    # only send the column when used, so creating works before migration 005 is applied
    if description is not None:
        new_group["description"] = description

    try:
        res = supabase.table("groups").insert(new_group).execute()
    except Exception as e:
        return handle_db_error(e, "insert into groups")

    if not res.data:
        return {"error": "failed to insert into groups: the database returned no row"}, 500

    created_group = res.data[0]
    group_id = created_group["id"]

    # the on_group_created trigger makes the calendar; insert it here if migration 003 isn't applied
    cal = fetch_group_calendar(group_id)
    if not cal:
        try:
            cal_res = (
                supabase.table("calendars")
                .insert({"group_id": group_id, "name": created_group["name"]})
                .execute()
            )
        except Exception as e:
            return handle_db_error(e, f"insert calendar for new group {group_id} (is migration 003 applied?)")
        cal = cal_res.data[0] if cal_res.data else None

    return {
        "group": {
            **created_group,
            "role": "admin",
            "calendar_id": cal["id"] if cal else None,
        },
        "calendar": cal,
        "message": "Group created successfully",
    }, 201


@groups.get("/<group_id>")
@auth_required
def get_group(group_id):
    """Get details for a specific group."""
    group, error = load_group(group_id)
    if error:
        return error

    membership = get_group_membership(group_id, g.current_user.id)
    if not membership:
        return not_member(group_id, "view it")

    try:
        count_res = (
            supabase.table("group_members")
            .select("user_id", count="exact")
            .eq("group_id", group_id)
            .execute()
        )
    except Exception as e:
        return handle_db_error(e, "count group_members")
    member_count = count_res.count if count_res.count is not None else 1

    cal = fetch_group_calendar(group_id)

    return {
        "group": {
            **group,
            "role": membership.get("role", "member"),
            "joined_at": membership.get("joined_at"),
            "is_favorite": membership.get("is_favorite", False),
            "member_count": member_count,
            "calendar_id": cal["id"] if cal else None,
        },
        "calendar": cal,
    }, 200


@groups.get("/<group_id>/calendar")
@auth_required
def get_group_calendar_route(group_id):
    """Fetch the calendar associated with a group."""
    _, error = load_group(group_id)
    if error:
        return error

    if not get_group_membership(group_id, g.current_user.id):
        return not_member(group_id, "view its calendar")

    cal = fetch_group_calendar(group_id)
    if not cal:
        return {"error": f"group {group_id} has no calendar; apply migration 003 to backfill one"}, 404

    return {"calendar": cal}, 200


@groups.route("/<group_id>/favorite", methods=["PUT", "POST", "DELETE"])
@auth_required
def favorite_group(group_id):
    """
    Toggle or set whether the current user has favorited this group.
    - PUT: Body can specify {"is_favorite": true/false}. If omitted, toggles current value.
    - POST: Sets is_favorite to true (or body.is_favorite if provided).
    - DELETE: Sets is_favorite to false.
    Any member of the group can favorite/unfavorite for themselves.
    """
    if not is_uuid(group_id):
        return invalid_uuid("group_id", group_id)

    data = request.get_json(silent=True)
    is_fav = None
    if request.method == "DELETE":
        is_fav = False
    elif isinstance(data, dict) and "is_favorite" in data:
        if not isinstance(data["is_favorite"], bool):
            return {"error": f"is_favorite in request body must be true or false, got {data['is_favorite']!r}"}, 400
        is_fav = data["is_favorite"]
    elif request.method == "POST":
        is_fav = True

    # only a bodyless PUT toggle needs the current value
    if is_fav is None:
        membership = get_group_membership(group_id, g.current_user.id)
        if not membership:
            return favorite_target_missing(group_id)
        is_fav = not bool(membership.get("is_favorite", False))

    try:
        res = supabase.table("group_members").update({
            "is_favorite": is_fav
        }).eq("group_id", group_id).eq("user_id", g.current_user.id).execute()
    except Exception as e:
        return handle_db_error(e, "update group favorite")

    # no row updated means no membership, so membership is checked without a separate read
    if not res.data:
        return favorite_target_missing(group_id)

    return {
        "group_id": group_id,
        "is_favorite": is_fav,
        "message": f"Group {'favorited' if is_fav else 'unfavorited'} successfully",
    }, 200


@groups.put("/<group_id>")
@auth_required
def edit_group(group_id):
    """Edit group name and/or description - admin only."""
    group, error = load_group(group_id)
    if error:
        return error

    if not is_group_admin(group_id, g.current_user.id):
        return not_admin(group_id, "edit it")

    data, error = json_body()
    if error:
        return error

    changes = {}
    if "name" in data:
        name = data["name"]
        if not isinstance(name, str) or not name.strip():
            return {"error": "name in request body cannot be blank when provided"}, 400
        changes["name"] = name.strip()
    if "description" in data:
        description, error = clean_description(data["description"])
        if error:
            return {"error": error}, 400
        changes["description"] = description
    if not changes:
        return {"error": "request body must include at least one of: name, description"}, 400

    try:
        res = supabase.table("groups").update(changes).eq("id", group_id).execute()
    except Exception as e:
        return handle_db_error(e, f"update group {group_id}")

    if "name" in changes and changes["name"] != group["name"]:
        try:
            supabase.table("calendars").update({"name": changes["name"]}).eq("group_id", group_id).execute()
        except Exception as e:
            return handle_db_error(e, f"rename calendar for group {group_id}")

    cal = fetch_group_calendar(group_id)

    return {
        "group": {
            **(res.data[0] if res.data else {**group, **changes}),
            "calendar_id": cal["id"] if cal else None,
        },
        "calendar": cal,
        "message": "Group updated successfully",
    }, 200


@groups.delete("/<group_id>")
@auth_required
def delete_group(group_id):
    """Delete a group for every member - admin only."""
    _, error = load_group(group_id)
    if error:
        return error

    # created_by isn't enough: a creator who left or was demoted has no say
    if not is_group_admin(group_id, g.current_user.id):
        return not_admin(group_id, "delete it")

    try:
        supabase.table("groups").delete().eq("id", group_id).execute()
    except Exception as e:
        return handle_db_error(e, f"delete group {group_id}")

    return {"message": "Group deleted successfully"}, 200


# Group Members management
@groups.get("/<group_id>/members")
@auth_required
def get_group_members(group_id):
    """List all members and their roles in a group."""
    _, error = load_group(group_id)
    if error:
        return error

    if not get_group_membership(group_id, g.current_user.id):
        return not_member(group_id, "list its members")

    try:
        res = (
            supabase.table("group_members")
            .select(MEMBER_SELECT)
            .eq("group_id", group_id)
            .order("joined_at")
            .execute()
        )
    except Exception as e:
        return handle_db_error(e, "select group_members")

    return {"members": [format_member(row) for row in res.data or []]}, 200


@groups.post("/<group_id>/invitations")
@auth_required
def invite_group_member(group_id):
    """Invite an accepted friend or send an email invite to the group - admin only."""
    group, error = load_group(group_id)
    if error:
        return error

    if not is_group_admin(group_id, g.current_user.id):
        return not_admin(group_id, "invite members")

    data, error = json_body()
    if error:
        return error

    user_id = data.get("user_id")
    email = data.get("email")
    if not user_id and not email:
        return {"error": "user_id or email in request body is required"}, 400

    role = data.get("role", "member")
    if role not in ROLES:
        return {"error": f"role in request body must be 'admin' or 'member', got '{role}'"}, 400

    # If email is provided, check if a registered user already has this email
    if email:
        email = email.strip().lower()
        if "@" not in email:
            return {"error": "Invalid email address format"}, 400
        try:
            profile_res = supabase.table("profiles").select("id").eq("email", email).limit(1).execute()
            if profile_res.data:
                user_id = profile_res.data[0]["id"]
        except Exception as e:
            return handle_db_error(e, "lookup profile by email")

    # Flow A: Inviting an existing user
    if user_id:
        if not is_uuid(user_id):
            return invalid_uuid("user_id", user_id, "request body")

        try:
            user_res = (
                supabase.table("profiles")
                .select("id, username, name")
                .eq("id", user_id)
                .limit(1)
                .execute()
            )
        except Exception as e:
            return handle_db_error(e, "select profile to invite")
        if not user_res.data:
            return {"error": f"user {user_id} not found"}, 404

        if get_group_membership(group_id, user_id):
            return {"error": f"user {user_id} is already a member of group {group_id}"}, 409

        if not are_friends(g.current_user.id, user_id):
            return {"error": f"user_id in request body must be an accepted friend of yours to invite them to group {group_id}, got user {user_id}"}, 403

        try:
            pending = (
                supabase.table("group_invitations")
                .select("id")
                .eq("group_id", group_id)
                .eq("invited_user_id", user_id)
                .eq("status", "pending")
                .limit(1)
                .execute()
            )
        except Exception as e:
            return handle_db_error(e, "select pending group_invitations")
        if pending.data:
            return {"error": f"user {user_id} already has a pending invitation to group {group_id}"}, 409

        try:
            insert_res = (
                supabase.table("group_invitations")
                .insert({
                    "group_id": group_id,
                    "invited_by": g.current_user.id,
                    "invited_user_id": user_id,
                    "role": role,
                })
                .execute()
            )
        except Exception as e:
            return handle_db_error(e, "insert into group_invitations")

        if not insert_res.data:
            return {"error": "failed to insert into group_invitations: the database returned no row"}, 500
        invitation = insert_res.data[0]

        try:
            dispatch_notification(
                user_id,
                "group_invite_received",
                f"You've been invited to join {group['name']}",
                title="Group Invitation",
                actor_id=g.current_user.id,
                group_id=group_id,
                data={"invitation_id": invitation["id"], "group_name": group["name"]},
            )
        except Exception as e:
            logger.warning("Failed to create invite notification for %s: %s", invitation["id"], e)

        return {"invitation": invitation, "message": "Invitation sent successfully"}, 201

    # Flow B: Inviting a non-registered user by email
    try:
        pending = (
            supabase.table("group_invitations")
            .select("id")
            .eq("group_id", group_id)
            .eq("invited_email", email)
            .eq("status", "pending")
            .limit(1)
            .execute()
        )
    except Exception as e:
        return handle_db_error(e, "select pending group_invitations by email")
    if pending.data:
        return {"error": f"Email '{email}' already has a pending invitation to group {group_id}"}, 409

    try:
        insert_res = (
            supabase.table("group_invitations")
            .insert({
                "group_id": group_id,
                "invited_by": g.current_user.id,
                "invited_email": email,
                "role": role,
            })
            .execute()
        )
    except Exception as e:
        return handle_db_error(e, "insert into group_invitations by email")

    if not insert_res.data:
        return {"error": "failed to insert into group_invitations: the database returned no row"}, 500
    invitation = insert_res.data[0]

    # Track in app_invitations for onboarding
    try:
        supabase.table("app_invitations").insert({
            "inviter_id": g.current_user.id,
            "email": email,
            "group_id": group_id,
            "status": "pending",
        }).execute()
    except Exception as e:
        logger.warning("Failed to insert app_invitation for %s: %s", email, e)

    # Send group invitation email via SMTP
    inviter_name = None
    if g.current_user.user_metadata:
        inviter_name = g.current_user.user_metadata.get("name")
    if not inviter_name:
        try:
            profile_res = supabase.table("profiles").select("name, username").eq("id", g.current_user.id).limit(1).execute()
            if profile_res.data:
                inviter_name = profile_res.data[0].get("name") or profile_res.data[0].get("username")
        except Exception:
            pass

    try:
        send_group_invite_email(
            to_email=email,
            inviter_name=inviter_name or "A friend",
            group_name=group["name"],
        )
    except Exception as e:
        logger.warning("Failed to send SMTP group invite email to %s: %s", email, e)

    return {"invitation": invitation, "message": f"Invitation email sent to {email}"}, 201


@groups.get("/<group_id>/invitations")
@auth_required
def list_group_invitations(group_id):
    """List pending invitations for a specific group (admins only)."""
    group, error = load_group(group_id)
    if error:
        return error

    if not is_group_admin(group_id, g.current_user.id):
        return not_admin(group_id, "view its invitations")

    status = request.args.get("status", "pending").lower().strip()

    try:
        query = (
            supabase.table("group_invitations")
            .select(
                "id, group_id, invited_by, invited_user_id, invited_email, role, status, created_at, updated_at, "
                "inviter:profiles!invited_by(id, name, username), "
                "invitee:profiles!invited_user_id(id, name, username)"
            )
            .eq("group_id", group_id)
            .order("created_at", desc=True)
        )
        if status != "all":
            query = query.eq("status", status)

        res = query.execute()
    except Exception as e:
        return handle_db_error(e, f"select group invitations for group {group_id}")

    invitations = []
    for row in res.data or []:
        invitations.append({
            "id": row["id"],
            "group_id": row["group_id"],
            "role": row["role"],
            "status": row["status"],
            "invited_email": row.get("invited_email"),
            "invited_user_id": row.get("invited_user_id"),
            "created_at": row.get("created_at"),
            "updated_at": row.get("updated_at"),
            "inviter": row.get("inviter") or {},
            "invitee": row.get("invitee") or {},
        })

    return {"invitations": invitations}, 200


@groups.delete("/<group_id>/invitations/<invitation_id>")
@auth_required
def cancel_group_invitation(group_id, invitation_id):
    """Cancel or revoke a pending group invitation (admins only)."""
    group, error = load_group(group_id)
    if error:
        return error

    if not is_uuid(invitation_id):
        return invalid_uuid("invitation_id", invitation_id)

    try:
        invitation = fetch_group_invitation(invitation_id)
    except Exception as e:
        return handle_db_error(e, "select group invitation")

    if not invitation or str(invitation.get("group_id")) != str(group_id):
        return {"error": f"invitation {invitation_id} not found in group {group_id}"}, 404

    is_inviter = str(invitation.get("invited_by")) == str(g.current_user.id)
    if not (is_group_admin(group_id, g.current_user.id) or is_inviter):
        return not_admin(group_id, "cancel its invitations")

    if invitation.get("status") != "pending":
        return {
            "error": f"invitation {invitation_id} cannot be canceled because its status is '{invitation.get('status')}'"
        }, 400

    now_iso = datetime.now(timezone.utc).isoformat()
    try:
        supabase.table("group_invitations").update({
            "status": "canceled",
            "updated_at": now_iso,
        }).eq("id", invitation_id).execute()
    except Exception as e:
        return handle_db_error(e, f"cancel group invitation {invitation_id}")

    # Clean up any pending in-app notification sent to the invitee
    try:
        supabase.table("notifications").delete().eq("type", "group_invite_received").eq("group_id", group_id).filter("data->>invitation_id", "eq", invitation_id).execute()
    except Exception as e:
        logger.warning("Failed to clean up notification for canceled invitation %s: %s", invitation_id, e)

    return {"message": "Invitation canceled successfully"}, 200


@groups.get("/invitations")
@auth_required
def get_group_invitations():
    """List the current user's pending group invitations, with group name and inviter profile."""
    try:
        res = (
            supabase.table("group_invitations")
            .select("id, group_id, role, status, created_at, groups(name), inviter:profiles!invited_by(id, name, username)")
            .eq("invited_user_id", g.current_user.id)
            .eq("status", "pending")
            .order("created_at", desc=True)
            .execute()
        )
    except Exception as e:
        return handle_db_error(e, "select group_invitations for the current user")

    invitations = []
    for row in res.data or []:
        group = row.get("groups") or {}
        invitations.append({
            "id": row["id"],
            "group_id": row["group_id"],
            "group_name": group.get("name"),
            "role": row["role"],
            "status": row["status"],
            "created_at": row.get("created_at"),
            "inviter": row.get("inviter") or {},
        })

    return {"invitations": invitations}, 200


@groups.put("/invitations/<invitation_id>")
@auth_required
def respond_to_group_invitation(invitation_id):
    """Accept or decline a group invitation - invitee only."""
    if not is_uuid(invitation_id):
        return invalid_uuid("invitation_id", invitation_id)

    data, error = json_body()
    if error:
        return error
    accepted = data.get("accepted")
    if not isinstance(accepted, bool):
        return {"error": f"accepted in request body must be true or false, got {accepted!r}"}, 400

    try:
        invitation = fetch_group_invitation(invitation_id)
    except Exception as e:
        return handle_db_error(e, "select group invitation")
    if not invitation:
        return {"error": f"invitation {invitation_id} not found"}, 404

    user_id = g.current_user.id
    if str(invitation.get("invited_user_id")) != str(user_id):
        return {"error": f"you must be the invited user of invitation {invitation_id} to respond to it"}, 403
    if invitation["status"] != "pending":
        return {"error": f"invitation {invitation_id} must be pending to respond to it, got status '{invitation['status']}'"}, 400

    group_id = invitation["group_id"]
    member = None
    if accepted:
        try:
            if not get_group_membership(group_id, user_id):
                supabase.table("group_members").insert({
                    "group_id": group_id,
                    "user_id": user_id,
                    "role": invitation["role"],
                }).execute()
            member_res = (
                supabase.table("group_members")
                .select(MEMBER_SELECT)
                .eq("group_id", group_id)
                .eq("user_id", user_id)
                .limit(1)
                .execute()
            )
        except Exception as e:
            return handle_db_error(e, "insert accepted invitee into group_members")
        if member_res.data:
            member = {"group_id": group_id, **format_member(member_res.data[0])}

    status = "accepted" if accepted else "rejected"
    try:
        supabase.table("group_invitations").update({
            "status": status,
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }).eq("id", invitation_id).execute()
    except Exception as e:
        return handle_db_error(e, f"update group invitation {invitation_id}")

    # an answered invite left in the feed would keep showing accept/decline
    try:
        supabase.table("notifications").delete().eq("type", "group_invite_received").eq("group_id", group_id).filter("data->>invitation_id", "eq", invitation_id).execute()
    except Exception as e:
        logger.warning("Failed to clean up notification for answered invitation %s: %s", invitation_id, e)

    if accepted:
        try:
            inviter_id = invitation.get("invited_by")
            if inviter_id and str(inviter_id) != str(user_id):
                p_res = supabase.table("profiles").select("name, username").eq("id", user_id).limit(1).execute()
                p_data = p_res.data[0] if p_res.data else {}
                user_name = p_data.get("name") or p_data.get("username") or "Someone"

                group_obj, _ = load_group(group_id)
                group_name = group_obj.get("name") if group_obj else "the group"

                dispatch_notification(
                    recipient_user_ids=inviter_id,
                    notification_type="general",
                    title=group_name,
                    message=f"{user_name} accepted your invitation to join {group_name}",
                    actor_id=user_id,
                    group_id=group_id,
                    data={
                        "group_id": str(group_id),
                        "invitation_id": str(invitation_id),
                        "action": "invitation_accepted",
                    },
                )
        except Exception as e:
            logger.warning("Failed to notify inviter %s for invitation %s: %s", invitation.get("invited_by"), invitation_id, e)

    body = {"message": f"Invitation {status}"}
    if accepted:
        body["member"] = member
    return body, 200


@groups.put("/<group_id>/members/<user_id>")
@auth_required
def update_group_member_role(group_id, user_id):
    """Promote or demote a member's role (admin vs member) - admin only."""
    _, error = load_group(group_id)
    if error:
        return error
    if not is_uuid(user_id):
        return invalid_uuid("user_id", user_id)

    if not is_group_admin(group_id, g.current_user.id):
        return not_admin(group_id, "change member roles")

    data, error = json_body()
    if error:
        return error

    role = data.get("role")
    if role not in ROLES:
        return {"error": f"role in request body must be 'admin' or 'member', got '{role}'"}, 400

    target_membership = get_group_membership(group_id, user_id)
    if not target_membership:
        return {"error": f"user {user_id} is not a member of group {group_id}"}, 404

    if target_membership.get("role") == "admin" and role == "member" and count_admins(group_id) <= 1:
        return {"error": f"cannot demote user {user_id}: they are the only admin of group {group_id}; promote another member first"}, 400

    try:
        update_res = (
            supabase.table("group_members")
            .update({"role": role})
            .eq("group_id", group_id)
            .eq("user_id", user_id)
            .execute()
        )
    except Exception as e:
        return handle_db_error(e, "update group_members role")

    member_row = update_res.data[0] if update_res.data else target_membership

    if str(user_id) != str(g.current_user.id):
        try:
            group_obj, _ = load_group(group_id)
            group_name = group_obj.get("name") if group_obj else "the group"
            role_desc = "an admin" if role == "admin" else "a member"
            dispatch_notification(
                recipient_user_ids=user_id,
                notification_type="general",
                title=group_name,
                message=f"Your role in {group_name} was changed to {role_desc}",
                actor_id=g.current_user.id,
                group_id=group_id,
                data={
                    "group_id": str(group_id),
                    "role": role,
                    "action": "role_updated",
                },
            )
        except Exception as e:
            logger.warning("Failed to notify user %s of role update in group %s: %s", user_id, group_id, e)

    return {
        "member": member_row,
        "message": "Member role updated successfully",
    }, 200


@groups.delete("/<group_id>/members/<user_id>")
@auth_required
def remove_group_member(group_id, user_id):
    """Remove a member from the group (admin) or leave the group (self)."""
    _, error = load_group(group_id)
    if error:
        return error
    if not is_uuid(user_id):
        return invalid_uuid("user_id", user_id)

    target_membership = get_group_membership(group_id, user_id)
    if not target_membership:
        return {"error": f"user {user_id} is not a member of group {group_id}"}, 404

    is_self = g.current_user.id == user_id
    if not (is_self or is_group_admin(group_id, g.current_user.id)):
        return {"error": f"you can only remove yourself, or you must be an admin of group {group_id} to remove others"}, 403

    # an admin can't leave others stranded without one
    if target_membership.get("role") == "admin" and count_admins(group_id) <= 1:
        all_members = (
            supabase.table("group_members")
            .select("user_id")
            .eq("group_id", group_id)
            .execute()
        )
        if len(all_members.data or []) > 1:
            return {
                "error": f"cannot remove user {user_id}: they are the only admin of group {group_id} and other members remain; promote another admin first"
            }, 400

    try:
        supabase.table("group_members").delete().eq("group_id", group_id).eq("user_id", user_id).execute()
    except Exception as e:
        return handle_db_error(e, "delete from group_members")

    if not is_self:
        try:
            group_obj, _ = load_group(group_id)
            group_name = group_obj.get("name") if group_obj else "the group"
            dispatch_notification(
                recipient_user_ids=user_id,
                notification_type="general",
                title=group_name,
                message=f"You were removed from {group_name}",
                actor_id=g.current_user.id,
                group_id=group_id,
                data={
                    "group_id": str(group_id),
                    "action": "member_removed",
                },
            )
        except Exception as e:
            logger.warning("Failed to notify removed user %s for group %s: %s", user_id, group_id, e)

    # nobody can reach an empty group, so its calendar and events go with it
    try:
        remaining = (
            supabase.table("group_members")
            .select("user_id")
            .eq("group_id", group_id)
            .limit(1)
            .execute()
        )
        if not remaining.data:
            supabase.table("groups").delete().eq("id", group_id).execute()
    except Exception as e:
        return handle_db_error(e, f"delete empty group {group_id}")

    return {"message": "Member removed from group successfully"}, 200
