from flask import Blueprint, request

auth = Blueprint("auth", __name__)

@auth.get('/account')
def view_account():
    pass

@auth.post('/account')
def create_account():
    pass

@auth.put('/account')
def edit_account():
    pass

@auth.delete('/account')
def delete_account():
    pass

@auth.route('/login', methods=["POST"])
def login():
    pass

@auth.route('/logout', methods=["POST"])
def logout():
    pass
