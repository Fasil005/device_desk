from flask import after_this_request, jsonify
from flask_jwt_extended import create_access_token, get_jwt, get_jwt_identity, jwt_required, set_access_cookies, unset_jwt_cookies
from flask_smorest import Blueprint, abort
from sqlalchemy import select

from ..extensions import db
from ..models import RevokedToken, User
from ..schemas import LoginSchema, UserSchema

blp = Blueprint("auth", "auth", description="Employee authentication")


@blp.route("/login", methods=["POST"])
@blp.arguments(LoginSchema)
@blp.response(200, UserSchema)
def login(data):
    username = data["username"].strip().lower()
    user = db.session.scalar(select(User).where(User.username == username))
    if not user or not user.check_password(data["password"]):
        abort(401, message="Invalid username or password.")
    token = create_access_token(identity=str(user.id), additional_claims={"role": user.role})

    @after_this_request
    def add_auth_cookies(response):
        set_access_cookies(response, token)
        return response

    return user


@blp.route("/logout", methods=["POST"])
@blp.doc(
    security=[{"jwtCookie": []}],
    parameters=[{"in": "header", "name": "X-CSRF-TOKEN", "required": True, "schema": {"type": "string"}, "description": "Value from the csrf_access_token cookie."}],
)
@jwt_required()
def logout():
    db.session.add(RevokedToken(jti=get_jwt()["jti"]))
    db.session.commit()
    response = jsonify({"message": "Logged out."})
    unset_jwt_cookies(response)
    return response


@blp.route("/me", methods=["GET"])
@blp.doc(security=[{"jwtCookie": []}])
@jwt_required()
@blp.response(200, UserSchema)
def me():
    return db.session.get(User, int(get_jwt_identity()))
