import logging
from datetime import datetime, timezone
from flask import Blueprint, request, g
from helpers import supabase, auth_required, new_auth_client, handle_db_error, hand_off_admin_groups
from email_service import send_invite_email

logger = logging.getLogger("smart_calendar.auth")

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
            .select("id, username, email, name, avatar_url, created_at")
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
                "avatar_url": user.user_metadata.get("avatar_url") if user.user_metadata else None,
                "created_at": user.created_at
            }
        }, 200

@auth.post('/account')
def create_account():
    data = request.get_json(silent=True) or request.form
    if not data:
        return {"error": "Missing request body"}, 400

    username = (data.get('username') or "").strip()
    password = data.get('password')
    email = (data.get('email') or "").strip().lower()
    name = (data.get('name') or "").strip()
    if not all([username, password, email, name]):
        return {"error": "Missing one or more required fields: username, password, email, name"}, 400

    # 1. Pre-check if username is already taken in public.profiles
    try:
        existing_username = (
            supabase.table("profiles")
            .select("id")
            .ilike("username", username)
            .limit(1)
            .execute()
        )
        if existing_username.data:
            return {"error": f"Username '{username}' is already taken"}, 409
    except Exception as e:
        logger.warning("Failed to check username availability: %s", e)

    # 2. Pre-check if email is already registered in public.profiles
    try:
        existing_email = (
            supabase.table("profiles")
            .select("id")
            .ilike("email", email)
            .limit(1)
            .execute()
        )
        if existing_email.data:
            return {"error": f"Email '{email}' is already registered"}, 409
    except Exception as e:
        logger.warning("Failed to check email availability: %s", e)

    try:
        response = new_auth_client().auth.sign_up({
            "email": email,
            "password": password,
            "options": {
                "data": {
                    "name": name,
                    "username": username,
                    "email": email,
                }
            }
        })
    except Exception as e:
        body, status = handle_db_error(e)
        if status == 409:
            return body, 409
        err_msg = str(body.get("error", "")).lower()
        if "username" in err_msg:
            return {"error": f"Username '{username}' is already taken"}, 409
        if "already registered" in err_msg or "already exists" in err_msg or "email" in err_msg:
            return {"error": f"Email '{email}' is already registered"}, 409
        return body, status

    return {
        "message": "Account created successfully",
        "user": user_payload(response.user),
        # Contains access_token if email confirmation is disabled
        "session": session_payload(response.session)
    }, 201

@auth.put('/account')
@auth_required
def edit_account():
    data = request.get_json(silent=True) or request.form
    if not data:
        return {"error": "Missing request body"}, 400

    user_id = g.current_user.id

    # 1. Collect editable profile fields
    profile_updates = {}
    if "name" in data and data["name"] is not None:
        name = data["name"].strip()
        if not name:
            return {"error": "Name cannot be empty"}, 400
        profile_updates["name"] = name

    if "username" in data and data["username"] is not None:
        username = data["username"].strip()
        if not username:
            return {"error": "Username cannot be empty"}, 400
        profile_updates["username"] = username

    # 2. Handle password update if provided
    new_password = data.get("password")
    if new_password:
        if len(new_password) < 8:
            return {"error": "Password must be at least 8 characters"}, 400
        try:
            supabase.auth.admin.update_user_by_id(user_id, {"password": new_password})
        except Exception as e:
            return handle_db_error(e)

    # 3. Apply profile updates to public.profiles & sync user metadata
    if profile_updates:
        try:
            # Sync metadata to auth.users so JWT claims stay updated
            supabase.auth.admin.update_user_by_id(user_id, {"user_metadata": profile_updates})

            result = (
                supabase.table("profiles")
                .update(profile_updates)
                .eq("id", user_id)
                .execute()
            )
            updated_profile = result.data[0] if result.data else profile_updates
        except Exception as e:
            return handle_db_error(e)
    else:
        # If no profile fields changed (e.g., only password was updated), fetch current profile
        res = supabase.table("profiles").select("*").eq("id", user_id).limit(1).execute()
        updated_profile = res.data[0] if res.data else {}

    return {
        "message": "Account updated successfully",
        "profile": updated_profile
    }, 200

@auth.delete('/account')
@auth_required
def delete_account():
    user_id = g.current_user.id

    # runs first so a failure here leaves the account intact
    try:
        hand_off_admin_groups(user_id)
    except Exception as e:
        return handle_db_error(e, f"hand off admin groups for user {user_id}")

    try:
        # 1. Revoke all active sessions globally so access/refresh tokens are immediately invalidated
        if hasattr(g, "access_token") and g.access_token:
            try:
                supabase.auth.admin.sign_out(g.access_token, "global")
            except Exception as e:
                # deleting the auth user below ends these sessions anyway
                logger.warning("global sign out failed for user %s: %s", user_id, e)

        # 2. Delete public profile data (cascades to calendars, events, etc.)
        try:
            supabase.table("profiles").delete().eq("id", user_id).execute()
        except Exception as e:
            # profiles cascade from auth.users, so step 3 still removes the row
            logger.warning("delete from profiles failed for user %s: %s", user_id, e)

        # 3. Permanently delete the auth user from Supabase
        supabase.auth.admin.delete_user(user_id)
    except Exception as e:
        return handle_db_error(e, f"delete auth user {user_id}")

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
        err_dict, code = handle_db_error(e)
        if code in (400, 422):
            return err_dict, 401
        return err_dict, code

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
        err_dict, code = handle_db_error(e)
        if code in (400, 422):
            return err_dict, 401
        return err_dict, code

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
        return handle_db_error(e)
    return "", 204

@auth.post('/invite')
@auth_required
def invite_user():
    """
    Invite a new user to Smart Calendar by email using Python SMTP.
    Records the invitation in public.app_invitations and sends a clean invitation email.
    When the user registers in the app, the database trigger automatically links
    any pending invitations and notifications to their new account.
    """
    data = request.get_json(silent=True) or request.form or {}
    email = data.get("email")
    if not email or "@" not in email:
        return {"error": "A valid email address is required"}, 400

    email = email.strip().lower()

    if email == (g.current_user.email or "").strip().lower():
        return {"error": "You cannot invite yourself"}, 400

    # Check if a user with this email already has a completed account
    try:
        existing = supabase.table("profiles").select("id, username, name").eq("email", email).limit(1).execute()
        if existing.data:
            profile_name = existing.data[0].get("name")
            if profile_name not in (None, "", "New User"):
                return {"error": f"A user with email '{email}' already has an active account", "user_id": existing.data[0]["id"]}, 409
    except Exception as e:
        return handle_db_error(e, "check existing profile email")

    # Track or update app invitation record
    is_resend = False
    try:
        inv_check = supabase.table("app_invitations").select("id").eq("email", email).limit(1).execute()
        if inv_check.data:
            is_resend = True
            supabase.table("app_invitations").update({
                "inviter_id": g.current_user.id,
                "status": "pending",
                "created_at": datetime.now(timezone.utc).isoformat()
            }).eq("id", inv_check.data[0]["id"]).execute()
        else:
            supabase.table("app_invitations").insert({
                "inviter_id": g.current_user.id,
                "email": email,
                "status": "pending"
            }).execute()
    except Exception as e:
        logger.warning("Failed to record app_invitation for %s: %s", email, e)

    # Determine inviter's display name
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

    inviter_name = inviter_name or "A friend"

    # Send invitation email via SMTP
    try:
        send_invite_email(to_email=email, inviter_name=inviter_name)
    except ValueError as val_err:
        return {"error": str(val_err)}, 500
    except Exception as mail_err:
        logger.exception("Failed to send SMTP invite to %s: %s", email, mail_err)
        return {"error": f"Failed to send invite email: {str(mail_err)}"}, 500

    msg = f"Invitation email resent to {email}" if is_resend else f"Invitation email sent to {email}"
    return {"message": msg}, 201
