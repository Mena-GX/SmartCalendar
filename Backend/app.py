from flask import Flask

from routes.auth import auth
from routes.events import events
from routes.calendars import calendars
from routes.groups import groups
from routes.friendships import friendships
from routes.users import users

app = Flask(__name__)

app.register_blueprint(auth, url_prefix='/auth')
app.register_blueprint(events, url_prefix='/events')
app.register_blueprint(calendars, url_prefix='/calendars')
app.register_blueprint(groups, url_prefix='/groups')
app.register_blueprint(friendships, url_prefix='/friendships')
app.register_blueprint(users, url_prefix='/users')

@app.route('/')
def index():
    return {"message": "hello smart calendar world"}

if __name__ == '__main__':
    app.run('0.0.0.0', port=5000, debug=True)
