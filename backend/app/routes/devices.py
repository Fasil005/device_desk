from flask_jwt_extended import get_jwt_identity, jwt_required
from flask_smorest import Blueprint
from sqlalchemy import func, select

from ..extensions import db
from ..models import Claim, Device
from ..schemas import DeviceSchema

blp = Blueprint("devices", "devices", description="Organization device inventory")


@blp.route("", methods=["GET"])
@blp.doc(security=[{"jwtCookie": []}])
@jwt_required()
@blp.response(200, DeviceSchema(many=True))
def list_devices():
    user_id = int(get_jwt_identity())
    devices = db.session.scalars(select(Device).order_by(Device.category, Device.name)).all()
    claimed_by_device = dict(
        db.session.execute(
            select(Claim.device_id, func.coalesce(func.sum(Claim.quantity), 0)).group_by(Claim.device_id)
        ).all()
    )
    claimed_by_user = dict(
        db.session.execute(
            select(Claim.device_id, func.coalesce(func.sum(Claim.quantity), 0))
            .where(Claim.user_id == user_id)
            .group_by(Claim.device_id)
        ).all()
    )
    result = []
    for device in devices:
        claimed = int(claimed_by_device.get(device.id, 0))
        mine = int(claimed_by_user.get(device.id, 0))
        result.append(
            {
                "id": device.id,
                "name": device.name,
                "category": device.category,
                "description": device.description,
                "total_quantity": device.total_quantity,
                "claimed_quantity": claimed,
                "available_quantity": max(0, device.total_quantity - claimed),
                "max_per_user": device.max_per_user,
                "my_claimed_quantity": mine,
            }
        )
    return result
