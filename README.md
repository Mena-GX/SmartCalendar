# Smart Calendar Installation Instructions

To add Smart Calendar to your device, use the ssh clone link in order to create a copy of the project within your own computer.

Use the link: git clone \[link of the ssh clone for SmartCalendar]

If ssh link does not work use the HTTP link on your home device.

The link is: git clone \[link of the https clone of SmartCalendar]

To run everything simultaneously, use run.sh or run.ps1 for Linux and Windows, respectively. Instructions below are for doing it yourself.

For the Backend, make sure python is installed, then create a virtual environment in the Backend directory: `python3 -m venv .venv`

Activate your virtual environment:

On Linux: `source .venv/bin/activate`

On Windows: `.\.venv\scripts\Activate.ps1`

Install the dependencies: `pip install -r requirements.txt`

Copy `Backend/.env.example` to `Backend/.env` and fill in the Supabase URL and secret key.

If your Supabase database was created before the event description and hex color changes, run `Backend/db/migrations/001_event_description_hex_color.sql` once in the Supabase SQL editor.

Run the app: `python app.py`

For the frontend, copy `SmartCalendar/.env.example` to `SmartCalendar/.env.local` and set `EXPO_PUBLIC_API_URL` to your computer's LAN IP with port 5000. Your phone and computer must be on the same network. Then in `SmartCalendar/` run `npm install` and `npx expo start`.

## Reminder: Please do not create excess branches when developing the project. Work should remain generally within the master branch and be committed there.