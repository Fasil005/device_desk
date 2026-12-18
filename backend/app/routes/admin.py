from flask_jwt_extended import get_jwt, get_jwt_identity, jwt_required
from flask_smorest import Blueprint, abort
from sqlalchemy import select

from ..extensions import db
from ..models import Device, User
from ..schemas import AdminUserCreateSchema, DeviceCreateSchema, DeviceSchema, UserSchema

blp = Blueprint("admin", "admin", description="Admin-only employee and inventory management")


def require_admin():
    if get_jwt().get("role") != "admin":
        abort(403, message="Administrator access is required.")


@blp.route("/users", methods=["GET"])
@blp.doc(security=[{"jwtCookie": []}])
@jwt_required()
@blp.response(200, UserSchema(many=True))
def list_users():
    require_admin()
    return db.session.scalars(select(User).order_by(User.full_name)).all()


@blp.route("/users", methods=["POST"])
@blp.doc(
    security=[{"jwtCookie": []}],
    parameters=[{"in": "header", "name": "X-CSRF-TOKEN", "required": True, "schema": {"type": "string"}, "description": "Value from the csrf_access_token cookie."}],
)
@jwt_required()
@blp.arguments(AdminUserCreateSchema)
@blp.response(201, UserSchema)
def create_user(data):
    require_admin()
    username = data["username"].strip().lower()
    email = data["email"].strip().lower()
    if db.session.scalar(select(User.id).where(User.username == username)):
        abort(409, message="That username is already in use.")
    if db.session.scalar(select(User.id).where(User.email == email)):
        abort(409, message="An account with that email already exists.")
    user = User(username=username, email=email, full_name=data["full_name"].strip(), department=data["department"].strip())
    user.set_password(data["password"])
    db.session.add(user)
    db.session.commit()
    return user


@blp.route("/devices", methods=["POST"])
@blp.doc(
    security=[{"jwtCookie": []}],
    parameters=[{"in": "header", "name": "X-CSRF-TOKEN", "required": True, "schema": {"type": "string"}, "description": "Value from the csrf_access_token cookie."}],
)
@jwt_required()
@blp.arguments(DeviceCreateSchema)
@blp.response(201, DeviceSchema)
def create_device(data):
    require_admin()
    if db.session.scalar(select(Device.id).where(Device.name == data["name"].strip())):
        abort(409, message="A device with that name already exists.")
    device = Device(
        name=data["name"].strip(),
        category=data["category"].strip(),
        description=data["description"].strip(),
        total_quantity=data["total_quantity"],
        max_per_user=data["max_per_user"],
    )
    db.session.add(device)
    db.session.commit()
    return {
        "id": device.id,
        "name": device.name,
        "category": device.category,
        "description": device.description,
        "total_quantity": device.total_quantity,
        "claimed_quantity": 0,
        "available_quantity": device.total_quantity,
        "max_per_user": device.max_per_user,
        "my_claimed_quantity": 0,
    }
