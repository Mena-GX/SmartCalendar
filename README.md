# Smart Calendar Installation Instructions

To add Smart Calendar to your device, use the ssh clone link in order to create a copy of the project within your own computer.

Use the link: git clone \[link of the ssh clone for SmartCalendar]

If ssh link does not work use the HTTP link on your home device.

The link is: git clone \[link of the https clone of SmartCalendar]

For the Backend, make sure python is installed, then create a virtual environment in the Backend directory: `python3 -m venv .venv`

Activate your virtual environment:

On Linux: `source .venv/bin/activate`

On Windows: `.\.venv\scripts\Activate.ps1`

Install the dependencies: `pip install -r requirements.txt`

Run the app: `python app.py`

## Reminder: Please do not create excess branches when developing the project. Work should remain generally within the master branch and be committed there.