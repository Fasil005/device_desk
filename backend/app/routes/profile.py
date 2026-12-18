from flask_jwt_extended import get_jwt_identity, jwt_required
from flask_smorest import Blueprint, abort

from ..extensions import db
from ..models import User
from ..schemas import ProfileUpdateSchema, UserSchema

blp = Blueprint("profile", "profile", description="Employee profile")


@blp.route("/me", methods=["PATCH"])
@blp.doc(
    security=[{"jwtCookie": []}],
    parameters=[{"in": "header", "name": "X-CSRF-TOKEN", "required": True, "schema": {"type": "string"}, "description": "Value from the csrf_access_token cookie."}],
)
@jwt_required()
@blp.arguments(ProfileUpdateSchema)
@blp.response(200, UserSchema)
def update_profile(data):
    user = db.session.get(User, int(get_jwt_identity()))
    if user is None:
        abort(404, message="Profile not found.")
    for field in ("full_name", "department"):
        if field in data:
            value = data[field].strip()
            if field == "full_name" and not value:
                abort(422, message="Name cannot be empty.")
            setattr(user, field, value)
    db.session.commit()
    return user
