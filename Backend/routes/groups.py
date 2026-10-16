from flask import Blueprint

groups = Blueprint('groups', __name__)

@groups.get("/")
def get_groups():
    pass

@groups.post("/")
def create_group():
    pass

@groups.put("/<group_id>")
def edit_group(group_id):
    pass

@groups.delete("/<group_id>")
def delete_group(group_id):
    pass

@groups.get("/members/<group_id>")
def get_group_members(group_id):
    pass
