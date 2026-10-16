from supabase import Client, ClientOptions, create_client
from uuid import UUID
from dotenv import load_dotenv
from flask import request, g
from functools import wraps
import os

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_SECRET_KEY = os.getenv("SUPABASE_SECRET_KEY")

supabase: Client = create_client(SUPABASE_URL, SUPABASE_SECRET_KEY)

PERSONAL_CALENDAR_NAME = "Personal"

def new_auth_client() -> Client:
    # signing in swaps a client's auth header to the user's token,
    # so sign-ins never touch the shared admin client
    return create_client(
        SUPABASE_URL,
        SUPABASE_SECRET_KEY,
        options=ClientOptions(persist_session=False, auto_refresh_token=False),
    )

def get_personal_calendar_id(user_id):
    existing = (
        supabase.table("calendars")
        .select("id")
        .eq("user_id", user_id)
        .eq("name", PERSONAL_CALENDAR_NAME)
        .limit(1)
        .execute()
    )
    if existing.data:
        return existing.data[0]["id"]
    created = (
        supabase.table("calendars")
        .insert({"user_id": user_id, "name": PERSONAL_CALENDAR_NAME})
        .execute()
    )
    return created.data[0]["id"]

def auth_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        auth_header = request.headers.get("Authorization")
        if not auth_header or not auth_header.startswith("Bearer "):
            return {"error": "Missing or invalid authorization header"}, 401
        jwt_token = auth_header.split()[1]
        try:
            user_response = supabase.auth.get_user(jwt_token)
            g.current_user = user_response.user
            g.access_token = jwt_token
        except Exception as e:
            return {"error": "Invalid or expired token", "details": str(e)}, 401
        return f(*args, **kwargs)
    return decorated_function

def is_uuid(value):
    try:
        UUID(str(value))
        return True
    except ValueError:
        return False