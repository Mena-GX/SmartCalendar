from flask import Blueprint, request, g
from helpers import supabase, auth_required, is_uuid

groups = Blueprint('groups', __name__)

@groups.get("/")
@auth_required
def get_groups():
    """List all groups the current user belongs to or created."""
    pass

@groups.post("/")
@auth_required
def create_group():
    """Create a new group (creator is automatically assigned admin role)."""
    pass

@groups.get("/<group_id>")
@auth_required
def get_group(group_id):
    """Get details for a specific group."""
    pass

@groups.put("/<group_id>")
@auth_required
def edit_group(group_id):
    """Edit group details (e.g. name) - admin only."""
    pass

@groups.delete("/<group_id>")
@auth_required
def delete_group(group_id):
    """Delete a group - creator/admin only."""
    pass

# Group Members management
@groups.get("/<group_id>/members")
@groups.get("/members/<group_id>")
@auth_required
def get_group_members(group_id):
    """List all members and their roles in a group."""
    pass

@groups.post("/<group_id>/members")
@auth_required
def add_group_member(group_id):
    """Add a user to the group - admin only."""
    pass

@groups.put("/<group_id>/members/<user_id>")
@auth_required
def update_group_member_role(group_id, user_id):
    """Promote or demote a member's role (admin vs member) - admin only."""
    pass

@groups.delete("/<group_id>/members/<user_id>")
@auth_required
def remove_group_member(group_id, user_id):
    """Remove a member from the group (admin) or leave the group (self)."""
    pass
