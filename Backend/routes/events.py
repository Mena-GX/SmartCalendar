from flask import Blueprint, request

events = Blueprint('events', __name__)

@events.get('/')
def view_event():
    pass

@events.post('/')
def create_event():
    pass

@events.put('/')
def edit_event():
    pass

@events.delete('/')
def delete_event():
    pass
