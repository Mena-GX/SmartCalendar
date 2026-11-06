import http.client

# Increase HTTP header line limit (default 64KB) so Werkzeug doesn't reject
# clients holding legacy oversized tokens with HTTP 431 before they can be refreshed.
http.client._MAXLINE = 4 * 1024 * 1024

from flask import Flask
from logging_config import setup_logging

from routes.auth import auth
from routes.events import events
from routes.calendars import calendars
from routes.groups import groups
from routes.friendships import friendships
from routes.users import users
from routes.notifications import notifications

# ==============================================================================
# Logging Configuration
# ==============================================================================
# Set to True to print logs to the terminal/console, or False to silence console
# output. Logs will always continue to be saved to Backend/logs/backend.log.
# (Can also be overridden by setting LOG_TO_CONSOLE=true/false in the environment)
LOG_TO_CONSOLE = False

app = Flask(__name__)
setup_logging(app, log_to_console=LOG_TO_CONSOLE)

app.register_blueprint(auth, url_prefix='/auth')
app.register_blueprint(events, url_prefix='/events')
app.register_blueprint(calendars, url_prefix='/calendars')
app.register_blueprint(groups, url_prefix='/groups')
app.register_blueprint(friendships, url_prefix='/friendships')
app.register_blueprint(users, url_prefix='/users')
app.register_blueprint(notifications, url_prefix='/notifications')

@app.route('/')
def index():
    return {"message": "hello smart calendar world"}

if __name__ == '__main__':
    app.run('0.0.0.0', port=5000, debug=True)

