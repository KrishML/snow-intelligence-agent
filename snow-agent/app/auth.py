"""Authentication shared by all API routers.

Two credentials are accepted: the static bearer token (scripts, Telegram, tests) and a
signed httpOnly session cookie issued by ``/api/auth/login`` (the browser UI). Cookie
sessions must also present a CSRF token on state-changing requests; bearer requests
cannot be forged cross-site, so they are exempt.
"""

from __future__ import annotations

import hashlib
import hmac
import time
import uuid
from typing import Annotated

from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.settings import settings

SESSION_COOKIE = "snow_session"
CSRF_HEADER = "X-CSRF-Token"
_SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}
_bearer = HTTPBearer(auto_error=False)


def _key() -> bytes:
    secret = settings.session_secret or settings.api_bearer_token
    return hashlib.sha256(f"snow-session:{secret}".encode()).digest()


def _mac(message: str) -> str:
    return hmac.new(_key(), message.encode(), hashlib.sha256).hexdigest()


def create_session_token(user_id: uuid.UUID, now: float | None = None) -> str:
    expires = int((now if now is not None else time.time()) + settings.session_ttl_seconds)
    payload = f"{user_id}.{expires}"
    return f"{payload}.{_mac(payload)}"


def session_user(token: str | None, now: float | None = None) -> uuid.UUID | None:
    """Return the user for a valid, unexpired session token, else None."""
    if not token or not (settings.session_secret or settings.api_bearer_token):
        return None
    try:
        user, expires, signature = token.split(".")
        if not hmac.compare_digest(signature, _mac(f"{user}.{expires}")):
            return None
        if int(expires) <= (now if now is not None else time.time()):
            return None
        return uuid.UUID(user)
    except ValueError:
        return None


def csrf_token_for(session_token: str) -> str:
    return _mac(f"csrf:{session_token}")


def authenticated_user(token: str | None) -> uuid.UUID:
    if not settings.api_bearer_token:
        raise HTTPException(
            status_code=503,
            detail="API authentication is not configured.",
        )
    if token is None or not hmac.compare_digest(token, settings.api_bearer_token):
        raise HTTPException(status_code=401, detail="Invalid or missing bearer token.")
    return settings.default_user_id


def require_user(
    request: Request,
    credentials: Annotated[
        HTTPAuthorizationCredentials | None, Depends(_bearer)
    ] = None,
) -> uuid.UUID:
    if credentials is not None:
        return authenticated_user(credentials.credentials)
    cookie = request.cookies.get(SESSION_COOKIE)
    user_id = session_user(cookie)
    if user_id is None:
        # No usable credential: report it like a missing bearer token.
        return authenticated_user(None)
    if request.method not in _SAFE_METHODS:
        sent = request.headers.get(CSRF_HEADER, "")
        if not hmac.compare_digest(sent, csrf_token_for(cookie)):
            raise HTTPException(status_code=403, detail="Invalid or missing CSRF token.")
    return user_id


def require_admin(
    user_id: Annotated[uuid.UUID, Depends(require_user)],
) -> uuid.UUID:
    if user_id not in settings.admin_user_ids:
        raise HTTPException(status_code=403, detail="Administrator access required.")
    return user_id
