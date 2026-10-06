from supabase import Client, create_client
from dotenv import load_dotenv
import os

load_dotenv()

def get_client() -> Client:
    return create_client(os.getenv("SUPABASE_URL"), os.getenv("SUPABASE_PUBLISHABLE_KEY"))


