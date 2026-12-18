from datetime import timezone

from flask_jwt_extended import get_jwt, get_jwt_identity, jwt_required
from flask_smorest import Blueprint, abort
from sqlalchemy import func, select

from ..extensions import db
from ..models import Claim, Device
from ..schemas import ClaimRequestSchema, ClaimSchema

blp = Blueprint("claims", "claims", description="Employee device claims")


def serialize_claim(claim):
    created_at = claim.created_at
    if created_at.tzinfo is None:
        created_at = created_at.replace(tzinfo=timezone.utc)
    return {
        "id": claim.id,
        "device_id": claim.device_id,
        "device_name": claim.device.name,
        "quantity": claim.quantity,
        "created_at": created_at,
    }


@blp.route("", methods=["POST"])
@blp.doc(
    security=[{"jwtCookie": []}],
    description="Employees can claim all requested device quantities in one transaction. Administrators cannot claim devices.",
    parameters=[{"in": "header", "name": "X-CSRF-TOKEN", "required": True, "schema": {"type": "string"}, "description": "Value from the csrf_access_token cookie."}],
)
@jwt_required()
@blp.arguments(ClaimRequestSchema)
@blp.response(201, ClaimSchema(many=True))
def create_claims(data):
    if get_jwt().get("role") == "admin":
        abort(403, message="Administrators cannot claim devices.")
    user_id = int(get_jwt_identity())
    items = data["items"]
    ids = sorted(item["device_id"] for item in items)
    devices = db.session.scalars(select(Device).where(Device.id.in_(ids)).order_by(Device.id).with_for_update()).all()
    by_id = {device.id: device for device in devices}
    if len(by_id) != len(ids):
        abort(404, message="One or more devices were not found.")

    pending = []
    for item in items:
        device = by_id[item["device_id"]]
        requested = item["quantity"]
        claimed_total = int(
            db.session.scalar(select(func.coalesce(func.sum(Claim.quantity), 0)).where(Claim.device_id == device.id))
        )
        own_total = int(
            db.session.scalar(
                select(func.coalesce(func.sum(Claim.quantity), 0)).where(
                    Claim.device_id == device.id, Claim.user_id == user_id
                )
            )
        )
        available = device.total_quantity - claimed_total
        if requested > available:
            abort(409, message=f"Only {max(0, available)} {device.name} item(s) remain available.")
        if device.max_per_user and own_total + requested > device.max_per_user:
            abort(409, message=f"The per-employee limit for {device.name} is {device.max_per_user}.")
        pending.append(Claim(user_id=user_id, device_id=device.id, quantity=requested))

    db.session.add_all(pending)
    db.session.commit()
    return [serialize_claim(claim) for claim in pending]


@blp.route("/me", methods=["GET"])
@blp.doc(security=[{"jwtCookie": []}])
@jwt_required()
@blp.response(200, ClaimSchema(many=True))
def my_claims():
    user_id = int(get_jwt_identity())
    claims = db.session.scalars(
        select(Claim).where(Claim.user_id == user_id).order_by(Claim.created_at.desc(), Claim.id.desc())
    ).all()
    return [serialize_claim(claim) for claim in claims]
