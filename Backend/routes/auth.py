from flask import Blueprint, request, g
from helpers import supabase, auth_required, new_auth_client

auth = Blueprint("auth", __name__)

def user_payload(user):
    metadata = user.user_metadata or {}
    return {
        "id": user.id,
        "email": user.email,
        "name": metadata.get("name"),
        "username": metadata.get("username"),
    }

def session_payload(session):
    if not session:
        return None
    return {
        "access_token": session.access_token,
        "refresh_token": session.refresh_token,
    }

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
        response = new_auth_client().auth.sign_up({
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

    return {
        "message": "Account created successfully",
        "user": user_payload(response.user),
        # Contains access_token if email confirmation is disabled
        "session": session_payload(response.session)
    }, 201

@auth.put('/account')
def edit_account():
    pass

@auth.delete('/account')
def delete_account():
    try:
        supabase.auth.admin.delete_user(g.current_user.id)
    except Exception as e:
        return {"error": str(e)}, 400
    return "", 204

@auth.route('/login', methods=["POST"])
def login():
    data = request.get_json(silent=True) or request.form
    email = data.get('email') if data else None
    password = data.get('password') if data else None
    if not email or not password:
        return {"error": "Missing email or password"}, 400

    try:
        response = new_auth_client().auth.sign_in_with_password({
            "email": email,
            "password": password
        })
    except Exception as e:
        return {"error": str(e)}, 401

    return {
        "user": user_payload(response.user),
        "session": session_payload(response.session)
    }, 200

@auth.route('/refresh', methods=["POST"])
def refresh():
    data = request.get_json(silent=True) or {}
    refresh_token = data.get('refresh_token')
    if not refresh_token:
        return {"error": "Missing refresh_token"}, 400

    try:
        response = new_auth_client().auth.refresh_session(refresh_token)
    except Exception as e:
        return {"error": str(e)}, 401

    return {
        "user": user_payload(response.user),
        "session": session_payload(response.session)
    }, 200

@auth.route('/logout', methods=["POST"])
@auth_required
def logout():
    try:
        # local scope ends only this device's session
        supabase.auth.admin.sign_out(g.access_token, "local")
    except Exception as e:
        return {"error": str(e)}, 400
    return "", 204
