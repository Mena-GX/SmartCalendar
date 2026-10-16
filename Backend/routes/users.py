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
        
    Best Practices:
        1. Exclude the current user (g.current_user.id) from results.
        2. Return only public fields: id, username, name (never return email/passwords).
        3. Use case-insensitive matching (.ilike()).
    """
    pass

@users.get('/<user_id>')
@auth_required
def get_user_profile(user_id):
    """
    Fetch the public profile of a specific user by ID.
    Used when tapping on a user's card in search results.
    """
    pass
