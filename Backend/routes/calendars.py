from flask import Blueprint

calendars = Blueprint("calendars", __name__)

@calendars.get('/')
def view_calendars():
    pass

@calendars.post('/')
def create_calendar():
    pass

@calendars.put('/<calendar_id>')
def edit_calendar(calendar_id):
    pass

@calendars.delete('/<calendar_id>')
def delete_calendar(calendar_id):
    pass
