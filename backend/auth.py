import os
import hashlib
from datetime import datetime, timedelta, timezone

import jwt
from pwdlib import PasswordHash


JWT_ALGORITHM = "HS256"
password_hash = PasswordHash.recommended()


class AuthConfigurationError(RuntimeError):
    pass


def get_jwt_secret() -> str:
    secret = os.getenv("JWT_SECRET_KEY", "").strip()
    if len(secret) < 32:
        raise AuthConfigurationError(
            "JWT_SECRET_KEY must be configured with at least 32 characters"
        )
    return secret


def hash_password(password: str) -> str:
    return password_hash.hash(password)


def verify_password(password: str, stored_hash: str) -> bool:
    return password_hash.verify(password, stored_hash)


def create_session_token(user_id: str, auth_version: int, remember_me: bool) -> tuple[str, int]:
    lifetime = timedelta(days=30) if remember_me else timedelta(hours=12)
    expires_at = datetime.now(timezone.utc) + lifetime
    token = jwt.encode(
        {
            "sub": user_id,
            "ver": auth_version,
            "iat": datetime.now(timezone.utc),
            "exp": expires_at,
        },
        get_jwt_secret(),
        algorithm=JWT_ALGORITHM,
    )
    return token, int(lifetime.total_seconds())


def decode_session_token(token: str) -> dict:
    return jwt.decode(
        token,
        get_jwt_secret(),
        algorithms=[JWT_ALGORITHM],
        options={"require": ["sub", "ver", "exp"]},
    )


def hash_reset_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()
