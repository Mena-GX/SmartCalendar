from flask import Flask

from routes.auth import auth
from routes.events import events

app = Flask(__name__)

app.register_blueprint(auth, url_prefix='/auth')
app.register_blueprint(events, url_prefix='/events')

@app.route('/')
def index():
    return {"message": "hello smart calendar world"}

if __name__ == '__main__':
    app.run('0.0.0.0', debug=True)
