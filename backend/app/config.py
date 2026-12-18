import os


class Config:
    API_TITLE = "Device Claims API"
    API_VERSION = "v1"
    OPENAPI_VERSION = "3.0.3"
    OPENAPI_URL_PREFIX = "/api"
    OPENAPI_SWAGGER_UI_PATH = "/docs"
    OPENAPI_SWAGGER_UI_URL = "https://cdn.jsdelivr.net/npm/swagger-ui-dist/"
    OPENAPI_SWAGGER_UI_CONFIG = {"withCredentials": True, "persistAuthorization": True}
    OPENAPI_COMPONENTS = {
        "securitySchemes": {
            "jwtCookie": {"type": "apiKey", "in": "cookie", "name": "access_token_cookie"}
        }
    }
    SQLALCHEMY_DATABASE_URI = os.getenv("DATABASE_URL", "sqlite:///device_claims.db")
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY")
    JWT_TOKEN_LOCATION = ["cookies"]
    JWT_COOKIE_SECURE = os.getenv("JWT_COOKIE_SECURE", "false").lower() == "true"
    JWT_COOKIE_SAMESITE = "Lax"
    JWT_COOKIE_CSRF_PROTECT = True
    JWT_ACCESS_CSRF_HEADER_NAME = "X-CSRF-TOKEN"
    JWT_ACCESS_TOKEN_EXPIRES = 60 * 60
    JWT_ACCESS_COOKIE_PATH = "/api/"
    JWT_CSRF_IN_COOKIES = True
    MAX_CONTENT_LENGTH = 1024 * 1024
    FRONTEND_ORIGIN = os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")
