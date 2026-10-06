from flask import Blueprint, request, g
from helpers import supabase, auth_required

auth = Blueprint("auth", __name__)

@auth.get('/account')
@auth_required
def view_account():
    user = g.current_user
    try:
        profile = (
            supabase.table("profiles")
            .select("id, username, email, name, created_at")
            .eq("id", user.id)
            .single()
            .execute()
        )
        return {"profile": profile.data}, 200
    except Exception as e:
        # Fallback to auth metadata if profile query fails
        return {
            "profile": {
                "id": user.id,
                "email": user.email,
                "username": user.user_metadata.get("username") if user.user_metadata else None,
                "name": user.user_metadata.get("name") if user.user_metadata else None,
                "created_at": user.created_at
            }
        }, 200

@auth.post('/account')
def create_account():
    data = request.get_json(silent=True) or request.form
    if not data:
        return {"error": "Missing request body"}, 400

    username = data.get('username')
    password = data.get('password')
    email = data.get('email')
    name = data.get('name')
    if not all([username, password, email, name]):
        return {"error": "Missing one or more required fields: username, password, email, name"}, 400

    try:
        response = supabase.auth.sign_up({
            "email": email,
            "password": password,
            "options": {
                "data": {
                    "name": name,
                    "username": username
                }
            }
        })
    except Exception as e:
        return {"error": str(e)}, 400

    user = response.user
    session = response.session
    return {
        "message": "Account created successfully",
        "user": {
            "id": user.id,
            "email": user.email,
            "name": name,
            "username": username
        },
        # Contains access_token if email confirmation is disabled
        "session": {
            "access_token": session.access_token,
            "refresh_token": session.refresh_token
        } if session else None
    }, 201

@auth.put('/account')
def edit_account():
    pass

@auth.delete('/account')
def delete_account():
    pass

@auth.route('/login', methods=["POST"])
def login():
    pass

@auth.route('/logout', methods=["POST"])
def logout():
    pass
