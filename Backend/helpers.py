from supabase import Client, create_client
from dotenv import load_dotenv
from flask import request, g
from functools import wraps
import os

load_dotenv()

supabase: Client = create_client(os.getenv("SUPABASE_URL"), os.getenv("SUPABASE_SECRET_KEY"))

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
        except Exception as e:
            return {"error": "Invalid or expired token", "details": str(e)}, 401
        return f(*args, **kwargs)
    return decorated_function
