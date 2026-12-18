from flask import Flask, request
from flask_cors import CORS

from .config import Config
from .extensions import api, db, jwt


def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)
    if not app.config.get("JWT_SECRET_KEY"):
        raise RuntimeError("JWT_SECRET_KEY must be set in the environment")

    db.init_app(app)
    jwt.init_app(app)
    CORS(
        app,
        resources={r"/api/*": {"origins": [app.config["FRONTEND_ORIGIN"]]}},
        supports_credentials=True,
        allow_headers=["Content-Type", "X-CSRF-TOKEN"],
    )

    @app.after_request
    def add_security_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        if request.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    api.init_app(app)

    from .models import RevokedToken

    @jwt.token_in_blocklist_loader
    def is_token_revoked(_header, payload):
        return RevokedToken.query.filter_by(jti=payload["jti"]).first() is not None

    from .routes.admin import blp as admin_blp
    from .routes.auth import blp as auth_blp
    from .routes.claims import blp as claims_blp
    from .routes.devices import blp as devices_blp
    from .routes.profile import blp as profile_blp

    api.register_blueprint(auth_blp, url_prefix="/api/auth")
    api.register_blueprint(profile_blp, url_prefix="/api/profile")
    api.register_blueprint(devices_blp, url_prefix="/api/devices")
    api.register_blueprint(claims_blp, url_prefix="/api/claims")
    api.register_blueprint(admin_blp, url_prefix="/api/admin")

    return app
