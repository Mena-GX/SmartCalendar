import os
from dotenv import load_dotenv
from supabase import create_client, Client

load_dotenv()

supabase: Client = create_client(os.environ.get("SUPABASE_URL"), os.environ.get("SUPABASE_SECRET_KEY"))

USERS_TO_SEED = [
    {
        "email": "bodhis@vt.edu",
        "password": "SmartCalendarWoo!",
        "username": "bodhis",
        "name": "Bodhi Schemmel"
    }
    # Add your information here if you want   
]

def seed_users():
    for user_data in USERS_TO_SEED:
        res = supabase.auth.admin.create_user({
            "email": user_data["email"],
            "password": user_data["password"],
            "email_confirm": True,
            "user_metadata": {
                "name": user_data["name"],
                "username": user_data["username"]
            }
        })

        user_id = res.user.id
        print(f"Created Auth User: {user_data['email']} ({user_id})")

        supabase.table("profiles").upsert({
            "id": user_id,
            "username": user_data["username"],
            "email": user_data["email"],
            "name": user_data["name"]
        }).execute()

        print(f"Created Profile: {user_data['username']}")
    
if __name__ == "__main__":
    seed_users()
