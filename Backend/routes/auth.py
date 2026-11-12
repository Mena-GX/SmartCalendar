import logging
from datetime import datetime, timezone
from flask import Blueprint, request, g
from helpers import supabase, auth_required, new_auth_client, handle_db_error, hand_off_admin_groups, EXPO_REDIRECT_URL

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
                    "username": username,
                    "email": email,
                }
            }
        })
    except Exception as e:
        return handle_db_error(e)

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
    Invite a new user to Smart Calendar by email.
    Sends a Supabase invite email with a deep link redirecting to the app.
    If the user was previously invited but has not yet activated their account,
    resends the invitation.
    """
    data = request.get_json(silent=True) or request.form or {}
    email = data.get("email")
    if not email or "@" not in email:
        return {"error": "A valid email address is required"}, 400

    email = email.strip().lower()

    if email == (g.current_user.email or "").strip().lower():
        return {"error": "You cannot invite yourself"}, 400

    is_resend = False
    existing_user_id = None

    # Check if a user with this email already has a profile in public.profiles
    try:
        existing = supabase.table("profiles").select("id, username, name").eq("email", email).limit(1).execute()
        if existing.data:
            existing_user_id = existing.data[0]["id"]
            profile_name = existing.data[0].get("name")
            # Check with Supabase Auth to see if they are an active registered user vs a pending invited user
            try:
                auth_res = supabase.auth.admin.get_user_by_id(existing_user_id)
                auth_user = auth_res.user if hasattr(auth_res, "user") else auth_res

                # Check if this is an invited user who never finished account onboarding.
                # When invited, auth_user.invited_at is set and profile name defaults to 'New User'.
                is_stuck_invitee = bool(getattr(auth_user, "invited_at", None)) and (profile_name in (None, "", "New User"))

                if not is_stuck_invitee:
                    # An active user who signed up normally or has customized their profile
                    return {"error": f"A user with email '{email}' already has an active account", "user_id": existing_user_id}, 409

                # If they are a stuck invitee who clicked a previous verification link, Supabase marked
                # confirmed_at. Supabase GoTrue will reject invite_user_by_email for confirmed users with 422,
                # so we cleanly reset the incomplete placeholder user so a fresh invite can be dispatched.
                if getattr(auth_user, "confirmed_at", None) or getattr(auth_user, "email_confirmed_at", None):
                    try:
                        # Clear foreign key references on pending invitations before deleting
                        supabase.table("group_invitations").update({"invited_user_id": None}).eq("invited_user_id", existing_user_id).execute()
                        supabase.table("event_invitations").update({"invited_user_id": None}).eq("invited_user_id", existing_user_id).execute()
                        supabase.auth.admin.delete_user(existing_user_id)
                    except Exception as del_err:
                        logger.warning("Failed to reset stuck invited user %s: %s", existing_user_id, del_err)

                # Allow resending the invite
                is_resend = True
            except Exception as auth_err:
                logger.warning("Could not check auth status for user %s: %s", existing_user_id, auth_err)
                return {"error": f"A user with email '{email}' already has an account", "user_id": existing_user_id}, 409
    except Exception as e:
        return handle_db_error(e, "check existing profile email")

    # If no profile was found, check if there's an existing app_invitations record
    if not is_resend:
        try:
            pending = supabase.table("app_invitations").select("id").eq("email", email).limit(1).execute()
            if pending.data:
                is_resend = True
        except Exception as e:
            return handle_db_error(e, "check pending app invitation")

    # Track or update app invitation record
    try:
        inv_check = supabase.table("app_invitations").select("id").eq("email", email).limit(1).execute()
        if inv_check.data:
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

    # Send Supabase invite email with custom metadata and redirect URL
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
        supabase.auth.admin.invite_user_by_email(
            email,
            options={
                "data": {
                    "inviter_name": inviter_name or "A friend",
                },
                "redirect_to": EXPO_REDIRECT_URL
            }
        )
    except Exception as e:
        logger.warning("Failed to dispatch Supabase invite email: %s", e)
        err_msg = getattr(e, "message", str(e))
        status = getattr(e, "status", 500)
        if status == 429 or "security purposes" in err_msg.lower() or "rate" in err_msg.lower():
            return {"error": "Please wait a moment before resending an invitation to this email"}, 429
        if status in (400, 422) and "already been registered" in err_msg.lower():
            return {"error": f"A user with email '{email}' already has an active account"}, 409
        return {"error": f"Failed to send invite email: {err_msg}"}, status

    msg = f"Invitation email resent to {email}" if is_resend else f"Invitation email sent to {email}"
    return {"message": msg}, 201
