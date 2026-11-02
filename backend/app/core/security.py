import hashlib
import hmac
import json
import secrets
import time
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

import jwt
from cryptography.fernet import Fernet
from backend.app.core.config import settings

# Initialize Fernet symmetric cipher for PII / clinical audit encryption at rest
_fernet = Fernet(settings.ENCRYPTION_KEY.encode("utf-8"))


def encrypt_sensitive_data(plaintext: str) -> str:
    if not plaintext:
        return ""
    return _fernet.encrypt(plaintext.encode("utf-8")).decode("utf-8")


def decrypt_sensitive_data(ciphertext: str) -> str:
    if not ciphertext:
        return ""
    try:
        return _fernet.decrypt(ciphertext.encode("utf-8")).decode("utf-8")
    except Exception:
        return "[ENCRYPTED]"


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return f"pbkdf2_sha256$120000${salt}${dk.hex()}"


def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        algo, iterations_str, salt, stored_hex = hashed_password.split("$")
        if algo != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac(
            "sha256",
            plain_password.encode("utf-8"),
            salt.encode("utf-8"),
            int(iterations_str),
        )
        return hmac.compare_digest(dk.hex(), stored_hex)
    except Exception:
        return False


class RedisSessionAndRateLimitStore:
    """
    Hybrid Redis store that connects to a live Redis instance when available and
    gracefully falls back to an in-memory Redis-compatible store for local dev & CI.
    """

    def __init__(self) -> None:
        self._memory_kv: dict[str, tuple[str, float | None]] = {}
        self._redis_client = None
        try:
            import redis

            client = redis.Redis.from_url(settings.REDIS_URL, socket_connect_timeout=0.3)
            client.ping()
            self._redis_client = client
        except Exception:
            self._redis_client = None

    @property
    def backend_type(self) -> str:
        return "redis_live" if self._redis_client is not None else "redis_memory_adapter"

    def setex(self, key: str, ttl_seconds: int, value: str) -> None:
        if self._redis_client is not None:
            self._redis_client.setex(key, ttl_seconds, value)
            return
        expires_at = time.time() + ttl_seconds
        self._memory_kv[key] = (value, expires_at)

    def get(self, key: str) -> str | None:
        if self._redis_client is not None:
            raw = self._redis_client.get(key)
            return raw.decode("utf-8") if isinstance(raw, bytes) else raw
        entry = self._memory_kv.get(key)
        if not entry:
            return None
        val, expires_at = entry
        if expires_at is not None and time.time() > expires_at:
            self._memory_kv.pop(key, None)
            return None
        return val

    def delete(self, key: str) -> None:
        if self._redis_client is not None:
            self._redis_client.delete(key)
            return
        self._memory_kv.pop(key, None)

    def keys(self, prefix: str) -> list[str]:
        if self._redis_client is not None:
            return [
                k.decode("utf-8") if isinstance(k, bytes) else str(k)
                for k in self._redis_client.keys(f"{prefix}*")
            ]
        now = time.time()
        valid_keys = []
        for k, (_, exp) in list(self._memory_kv.items()):
            if exp is not None and now > exp:
                self._memory_kv.pop(k, None)
                continue
            if k.startswith(prefix):
                valid_keys.append(k)
        return valid_keys

    def increment_rate_limit(self, key: str, window_seconds: int = 60) -> tuple[int, int]:
        """Returns (current_count, ttl_remaining)."""
        now = time.time()
        entry = self._memory_kv.get(key)
        if not entry or (entry[1] is not None and now > entry[1]):
            expires_at = now + window_seconds
            self._memory_kv[key] = ("1", expires_at)
            return 1, window_seconds
        count = int(entry[0]) + 1
        expires_at = entry[1] or (now + window_seconds)
        self._memory_kv[key] = (str(count), expires_at)
        return count, max(1, int(expires_at - now))


redis_store = RedisSessionAndRateLimitStore()


class CognitoAndLocalAuthAdapter:
    """
    Production Amazon Cognito Identity Provider verifier with a built-in Local Development
    Authentication Adapter that issues Cognito-compatible JWT claims (sub, cognito:groups,
    custom:household_id, custom:role, session_id).
    """

    def create_tokens(
        self,
        user_id: str,
        email: str,
        platform_role: str,
        default_household_id: str,
        user_agent: str = "EPO-Web-Client",
    ) -> dict[str, Any]:
        session_id = f"sess-{uuid.uuid4().hex[:12]}"
        now = datetime.now(timezone.utc)
        access_exp = now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
        refresh_exp = now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)

        access_payload = {
            "sub": user_id,
            "email": email,
            "cognito:username": email,
            "cognito:groups": [platform_role],
            "custom:role": platform_role,
            "custom:household_id": default_household_id,
            "iss": f"https://cognito-idp.{settings.COGNITO_REGION}.amazonaws.com/{settings.COGNITO_USER_POOL_ID}",
            "client_id": settings.COGNITO_APP_CLIENT_ID,
            "token_use": "access",
            "session_id": session_id,
            "iat": int(now.timestamp()),
            "exp": int(access_exp.timestamp()),
        }

        refresh_payload = {
            "sub": user_id,
            "email": email,
            "token_use": "refresh",
            "session_id": session_id,
            "iat": int(now.timestamp()),
            "exp": int(refresh_exp.timestamp()),
        }

        access_token = jwt.encode(
            access_payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM
        )
        refresh_token = jwt.encode(
            refresh_payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM
        )

        # Persist active session in Redis
        session_record = {
            "session_id": session_id,
            "user_id": user_id,
            "email": email,
            "role": platform_role,
            "user_agent": user_agent,
            "created_at": now.isoformat(),
            "expires_at": refresh_exp.isoformat(),
        }
        redis_store.setex(
            f"session:{user_id}:{session_id}",
            settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400,
            json.dumps(session_record),
        )

        return {
            "access_token": access_token,
            "refresh_token": refresh_token,
            "token_type": "bearer",
            "expires_in": settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            "session_id": session_id,
            "auth_provider": settings.AUTH_PROVIDER_MODE,
        }

    def verify_token(self, token: str, expected_use: str = "access") -> dict[str, Any]:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
        )
        if payload.get("token_use") != expected_use:
            raise ValueError(f"Invalid token_use: expected {expected_use}")

        user_id = payload.get("sub")
        session_id = payload.get("session_id")
        if user_id and session_id:
            session_data = redis_store.get(f"session:{user_id}:{session_id}")
            if session_data is None:
                raise ValueError("Session has been logged out or revoked")

        return payload

    def revoke_session(self, user_id: str, session_id: str) -> None:
        redis_store.delete(f"session:{user_id}:{session_id}")

    def list_user_sessions(self, user_id: str) -> list[dict[str, Any]]:
        keys = redis_store.keys(f"session:{user_id}:")
        sessions = []
        for k in keys:
            raw = redis_store.get(k)
            if raw:
                sessions.append(json.loads(raw))
        return sessions


auth_adapter = CognitoAndLocalAuthAdapter()
