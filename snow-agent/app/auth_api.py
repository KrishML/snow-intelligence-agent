"""Browser session endpoints: login, me and logout."""

from __future__ import annotations

import hmac
import time
import uuid
from collections import defaultdict, deque
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field

from app.api_models import SessionInfo
from app.auth import (
    SESSION_COOKIE,
    create_session_token,
    csrf_token_for,
    require_user,
    session_user,
)
from app.settings import settings

router = APIRouter()
# Failed-login timestamps per client address. In-process only, so limits are per worker.
_failures: dict[str, deque[float]] = defaultdict(deque)


class LoginRequest(BaseModel):
    password: str = Field(max_length=512)


def _client_key(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def _retry_after(key: str, now: float) -> int | None:
    failures = _failures[key]
    while failures and failures[0] <= now - settings.login_window_seconds:
        failures.popleft()
    if len(failures) >= settings.login_max_failures:
        return max(1, int(failures[0] + settings.login_window_seconds - now) + 1)
    return None


def _session_payload(user_id: uuid.UUID, session_token: str | None) -> dict[str, Any]:
    return {
        "user_id": str(user_id),
        "is_admin": user_id in settings.admin_user_ids,
        "csrf_token": csrf_token_for(session_token) if session_token else None,
    }


@router.post("/api/auth/login", response_model=SessionInfo)
async def login(body: LoginRequest, request: Request, response: Response) -> dict[str, Any]:
    if not settings.api_bearer_token:
        raise HTTPException(status_code=503, detail="API authentication is not configured.")
    key, now = _client_key(request), time.time()
    wait = _retry_after(key, now)
    if wait is not None:
        raise HTTPException(
            status_code=429,
            detail="Too many failed attempts. Try again later.",
            headers={"Retry-After": str(wait)},
        )
    if not hmac.compare_digest(body.password, settings.api_bearer_token):
        _failures[key].append(now)
        raise HTTPException(status_code=401, detail="Incorrect password.")
    _failures.pop(key, None)
    user_id = settings.default_user_id
    token = create_session_token(user_id)
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=settings.session_ttl_seconds,
        httponly=True,
        secure=settings.session_cookie_secure,
        samesite="strict",
        path="/api",
    )
    return _session_payload(user_id, token)


@router.get("/api/auth/me", response_model=SessionInfo)
async def me(
    request: Request, user_id: Annotated[uuid.UUID, Depends(require_user)]
) -> dict[str, Any]:
    cookie = request.cookies.get(SESSION_COOKIE)
    return _session_payload(user_id, cookie if session_user(cookie) else None)


@router.post("/api/auth/logout")
async def logout(response: Response) -> dict[str, str]:
    # Unauthenticated on purpose so an expired session can still be cleared.
    response.delete_cookie(SESSION_COOKIE, path="/api")
    return {"status": "logged_out"}
