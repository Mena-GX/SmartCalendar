from flask import Blueprint, request, g
from helpers import (
    supabase,
    auth_required,
    is_uuid,
    fetch_group,
    get_group_membership,
    is_group_admin,
    fetch_group_calendar,
)

groups = Blueprint('groups', __name__)

@groups.get("/")
@auth_required
def get_groups():
    """List all groups the current user belongs to or created."""
    user_id = g.current_user.id
    try:
        res = (
            supabase.table("groups")
            .select("id, name, created_by, created_at, group_members!inner(role, joined_at)")
            .eq("group_members.user_id", user_id)
            .order("created_at", desc=True)
            .execute()
        )
    except Exception as e:
        return {"error": str(e)}, 400

    raw_groups = res.data or []
    group_ids = [row["id"] for row in raw_groups]

    # Pre-fetch group calendars in one query to avoid N+1 queries
    calendars_by_group = {}
    if group_ids:
        try:
            cal_res = (
                supabase.table("calendars")
                .select("id, name, group_id, color")
                .in_("group_id", group_ids)
                .execute()
            )
            for c in cal_res.data or []:
                calendars_by_group[c["group_id"]] = c
        except Exception:
            pass

    groups_data = []
    for row in raw_groups:
        memberships = row.get("group_members") or []
        membership = memberships[0] if memberships else {}
        cal = calendars_by_group.get(row["id"])
        groups_data.append({
            "id": row["id"],
            "name": row["name"],
            "created_by": row["created_by"],
            "created_at": row["created_at"],
            "role": membership.get("role", "member"),
            "joined_at": membership.get("joined_at"),
            "calendar_id": cal["id"] if cal else None,
            "calendar": cal,
        })

    return {"groups": groups_data}, 200

@groups.post("/")
@auth_required
def create_group():
    """Create a new group (creator is automatically assigned admin role and a group calendar is created)."""
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    if not name:
        return {"error": "Group name is required"}, 400

    user_id = g.current_user.id
    new_group = {
        "name": name,
        "created_by": user_id,
    }

    try:
        res = supabase.table("groups").insert(new_group).execute()
    except Exception as e:
        return {"error": str(e)}, 400

    if not res.data:
        return {"error": "Failed to create group"}, 500

    created_group = res.data[0]
    group_id = created_group["id"]

    # Database trigger automatically creates the calendar; fetch it, with fallback insert if migration is not yet applied
    cal = fetch_group_calendar(group_id)
    if not cal:
        try:
            cal_res = (
                supabase.table("calendars")
                .insert({"group_id": group_id, "name": created_group["name"]})
                .execute()
            )
            cal = cal_res.data[0] if cal_res.data else None
        except Exception:
            cal = None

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
    if not is_uuid(group_id):
        return {"error": "Invalid group ID"}, 400

    group = fetch_group(group_id)
    if not group:
        return {"error": "Group not found"}, 404

    membership = get_group_membership(group_id, g.current_user.id)
    if not membership:
        return {"error": "Forbidden: You are not a member of this group"}, 403

    try:
        count_res = (
            supabase.table("group_members")
            .select("user_id", count="exact")
            .eq("group_id", group_id)
            .execute()
        )
        member_count = count_res.count if count_res.count is not None else 1
    except Exception:
        member_count = 1

    cal = fetch_group_calendar(group_id)

    return {
        "group": {
            **group,
            "role": membership.get("role", "member"),
            "joined_at": membership.get("joined_at"),
            "member_count": member_count,
            "calendar_id": cal["id"] if cal else None,
        },
        "calendar": cal,
    }, 200

@groups.get("/<group_id>/calendar")
@auth_required
def get_group_calendar_route(group_id):
    """Fetch the calendar associated with a group."""
    if not is_uuid(group_id):
        return {"error": "Invalid group ID"}, 400

    group = fetch_group(group_id)
    if not group:
        return {"error": "Group not found"}, 404

    if not get_group_membership(group_id, g.current_user.id):
        return {"error": "Forbidden: You are not a member of this group"}, 403

    cal = fetch_group_calendar(group_id)
    if not cal:
        return {"error": "Calendar not found for this group"}, 404

    return {"calendar": cal}, 200

@groups.put("/<group_id>")
@auth_required
def edit_group(group_id):
    """Edit group details (e.g. name) - admin only."""
    if not is_uuid(group_id):
        return {"error": "Invalid group ID"}, 400

    group = fetch_group(group_id)
    if not group:
        return {"error": "Group not found"}, 404

    if not is_group_admin(group_id, g.current_user.id):
        return {"error": "Forbidden: Admin privileges required"}, 403

    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    if not name:
        return {"error": "Group name is required"}, 400

    try:
        res = supabase.table("groups").update({"name": name}).eq("id", group_id).execute()
        # Keep group calendar name in sync
        supabase.table("calendars").update({"name": name}).eq("group_id", group_id).execute()
    except Exception as e:
        return {"error": str(e)}, 400

    cal = fetch_group_calendar(group_id)

    return {
        "group": {
            **(res.data[0] if res.data else {**group, "name": name}),
            "calendar_id": cal["id"] if cal else None,
        },
        "calendar": cal,
        "message": "Group updated successfully",
    }, 200

@groups.delete("/<group_id>")
@auth_required
def delete_group(group_id):
    """Delete a group - creator/admin only."""
    if not is_uuid(group_id):
        return {"error": "Invalid group ID"}, 400

    group = fetch_group(group_id)
    if not group:
        return {"error": "Group not found"}, 404

    is_creator = (group.get("created_by") == g.current_user.id)
    is_admin = is_group_admin(group_id, g.current_user.id)
    if not (is_creator or is_admin):
        return {"error": "Forbidden: Only group creator or admin can delete the group"}, 403

    try:
        supabase.table("groups").delete().eq("id", group_id).execute()
    except Exception as e:
        return {"error": str(e)}, 400

    return {"message": "Group deleted successfully"}, 200


# Group Members management
@groups.get("/<group_id>/members")
@auth_required
def get_group_members(group_id):
    """List all members and their roles in a group."""
    if not is_uuid(group_id):
        return {"error": "Invalid group ID"}, 400

    group = fetch_group(group_id)
    if not group:
        return {"error": "Group not found"}, 404

    current_membership = get_group_membership(group_id, g.current_user.id)
    if not current_membership:
        return {"error": "Forbidden: You are not a member of this group"}, 403

    try:
        res = (
            supabase.table("group_members")
            .select("group_id, user_id, role, joined_at, profiles(id, username, name)")
            .eq("group_id", group_id)
            .order("joined_at")
            .execute()
        )
    except Exception as e:
        return {"error": str(e)}, 400

    members = []
    for row in res.data or []:
        profile = row.get("profiles") or {}
        members.append({
            "user_id": row["user_id"],
            "role": row["role"],
            "joined_at": row.get("joined_at"),
            "username": profile.get("username"),
            "name": profile.get("name"),
        })

    return {"members": members}, 200


@groups.post("/<group_id>/members")
@auth_required
def add_group_member(group_id):
    """Add a user to the group - admin only."""
    if not is_uuid(group_id):
        return {"error": "Invalid group ID"}, 400

    group = fetch_group(group_id)
    if not group:
        return {"error": "Group not found"}, 404

    if not is_group_admin(group_id, g.current_user.id):
        return {"error": "Forbidden: Admin privileges required"}, 403

    data = request.get_json(silent=True) or {}
    user_id = data.get("user_id")
    if not user_id:
        return {"error": "user_id is required"}, 400
    if not is_uuid(user_id):
        return {"error": "Invalid user ID"}, 400

    role = data.get("role", "member")
    if role not in ("admin", "member"):
        return {"error": "Role must be 'admin' or 'member'"}, 400

    user_res = (
        supabase.table("profiles")
        .select("id, username, name")
        .eq("id", user_id)
        .limit(1)
        .execute()
    )
    if not user_res.data:
        return {"error": "User not found"}, 404

    if get_group_membership(group_id, user_id):
        return {"error": "User is already a member of this group"}, 409

    try:
        insert_res = (
            supabase.table("group_members")
            .insert({
                "group_id": group_id,
                "user_id": user_id,
                "role": role,
            })
            .execute()
        )
    except Exception as e:
        return {"error": str(e)}, 400

    member_row = insert_res.data[0] if insert_res.data else {"group_id": group_id, "user_id": user_id, "role": role}
    user_profile = user_res.data[0]
    return {
        "member": {
            "group_id": group_id,
            "user_id": user_id,
            "role": member_row.get("role", role),
            "joined_at": member_row.get("joined_at"),
            "username": user_profile.get("username"),
            "name": user_profile.get("name"),
        },
        "message": "Member added successfully",
    }, 201


@groups.put("/<group_id>/members/<user_id>")
@auth_required
def update_group_member_role(group_id, user_id):
    """Promote or demote a member's role (admin vs member) - admin only."""
    if not is_uuid(group_id) or not is_uuid(user_id):
        return {"error": "Invalid ID format"}, 400

    group = fetch_group(group_id)
    if not group:
        return {"error": "Group not found"}, 404

    if not is_group_admin(group_id, g.current_user.id):
        return {"error": "Forbidden: Admin privileges required"}, 403

    data = request.get_json(silent=True) or {}
    role = data.get("role")
    if role not in ("admin", "member"):
        return {"error": "Role must be 'admin' or 'member'"}, 400

    target_membership = get_group_membership(group_id, user_id)
    if not target_membership:
        return {"error": "Member not found in group"}, 404

    # Prevent demoting the only admin
    if target_membership.get("role") == "admin" and role == "member":
        admins = (
            supabase.table("group_members")
            .select("user_id")
            .eq("group_id", group_id)
            .eq("role", "admin")
            .execute()
        )
        if len(admins.data or []) <= 1:
            return {"error": "Cannot demote the only admin of the group"}, 400

    try:
        update_res = (
            supabase.table("group_members")
            .update({"role": role})
            .eq("group_id", group_id)
            .eq("user_id", user_id)
            .execute()
        )
    except Exception as e:
        return {"error": str(e)}, 400

    member_row = update_res.data[0] if update_res.data else target_membership
    return {
        "member": member_row,
        "message": "Member role updated successfully",
    }, 200


@groups.delete("/<group_id>/members/<user_id>")
@auth_required
def remove_group_member(group_id, user_id):
    """Remove a member from the group (admin) or leave the group (self)."""
    if not is_uuid(group_id) or not is_uuid(user_id):
        return {"error": "Invalid ID format"}, 400

    group = fetch_group(group_id)
    if not group:
        return {"error": "Group not found"}, 404

    target_membership = get_group_membership(group_id, user_id)
    if not target_membership:
        return {"error": "Member not found in group"}, 404

    is_self = (g.current_user.id == user_id)
    is_admin = is_group_admin(group_id, g.current_user.id)
    if not (is_self or is_admin):
        return {"error": "Forbidden: You can only remove yourself or you must be an admin"}, 403

    # If an admin is leaving or being removed, ensure another admin remains if other members exist
    if target_membership.get("role") == "admin":
        admins = (
            supabase.table("group_members")
            .select("user_id")
            .eq("group_id", group_id)
            .eq("role", "admin")
            .execute()
        )
        if len(admins.data or []) <= 1:
            all_members = (
                supabase.table("group_members")
                .select("user_id")
                .eq("group_id", group_id)
                .execute()
            )
            if len(all_members.data or []) > 1:
                return {
                    "error": "Cannot remove the only admin while other members remain. Promote another admin first."
                }, 400

    try:
        supabase.table("group_members").delete().eq("group_id", group_id).eq("user_id", user_id).execute()
    except Exception as e:
        return {"error": str(e)}, 400

    return {"message": "Member removed from group successfully"}, 200
