import re

from marshmallow import Schema, ValidationError, fields, validates, validates_schema


class StrictSchema(Schema):
    class Meta:
        unknown = "raise"


class LoginSchema(StrictSchema):
    username = fields.String(required=True, validate=lambda value: 1 <= len(value.strip()) <= 80)
    password = fields.String(required=True, load_only=True, validate=lambda value: 1 <= len(value) <= 128)


class UserSchema(StrictSchema):
    id = fields.Integer(dump_only=True)
    username = fields.String(dump_only=True)
    email = fields.Email(dump_only=True)
    full_name = fields.String()
    department = fields.String()
    role = fields.String(dump_only=True)


class ProfileUpdateSchema(StrictSchema):
    full_name = fields.String(validate=lambda value: 1 <= len(value.strip()) <= 120)
    department = fields.String(validate=lambda value: len(value) <= 120)

    @validates_schema
    def require_a_field(self, data, **kwargs):
        if not data:
            raise ValidationError("Provide at least one profile field to update.")


class DeviceCreateSchema(StrictSchema):
    name = fields.String(required=True, validate=lambda value: 1 <= len(value.strip()) <= 120)
    category = fields.String(required=True, validate=lambda value: 1 <= len(value.strip()) <= 80)
    description = fields.String(load_default="", validate=lambda value: len(value) <= 500)
    total_quantity = fields.Integer(required=True, strict=True, validate=lambda value: 1 <= value <= 100000)
    max_per_user = fields.Integer(load_default=0, strict=True, validate=lambda value: 0 <= value <= 100000)


class DeviceSchema(StrictSchema):
    id = fields.Integer()
    name = fields.String()
    category = fields.String()
    description = fields.String()
    total_quantity = fields.Integer()
    claimed_quantity = fields.Integer()
    available_quantity = fields.Integer()
    max_per_user = fields.Integer()
    my_claimed_quantity = fields.Integer()


class ClaimItemSchema(StrictSchema):
    device_id = fields.Integer(required=True, strict=True, validate=lambda value: value > 0)
    quantity = fields.Integer(required=True, strict=True, validate=lambda value: 1 <= value <= 1000)


class ClaimRequestSchema(StrictSchema):
    items = fields.List(fields.Nested(ClaimItemSchema), required=True, validate=lambda items: 1 <= len(items) <= 50)

    @validates_schema
    def unique_devices(self, data, **kwargs):
        ids = [item["device_id"] for item in data["items"]]
        if len(ids) != len(set(ids)):
            raise ValidationError("Each device may appear once; combine its quantity.")


class ClaimSchema(StrictSchema):
    id = fields.Integer()
    device_id = fields.Integer()
    device_name = fields.String()
    quantity = fields.Integer()
    created_at = fields.DateTime()


class AdminUserCreateSchema(StrictSchema):
    username = fields.String(required=True, validate=lambda value: re.fullmatch(r"[A-Za-z0-9_.-]{3,80}", value.strip()) is not None)
    email = fields.Email(required=True)
    full_name = fields.String(required=True, validate=lambda value: 1 <= len(value.strip()) <= 120)
    department = fields.String(load_default="", validate=lambda value: len(value) <= 120)
    password = fields.String(required=True, load_only=True, validate=lambda value: 4 <= len(value) <= 8)
