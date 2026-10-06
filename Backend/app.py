from flask import Flask
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)

@app.route('/')
def index():
    return {"message": "hello smart calendar world"}

if __name__ == '__main__':
    app.run(debug=True)
