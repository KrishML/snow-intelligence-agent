from __future__ import annotations

import time
import uuid

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app import auth, auth_api
from app.chat import api as chat_api
from app.main import app
from app.settings import settings

PASSWORD = "test-token"


class FakeChatSessions:
    async def create_session(self, user_id, initial_message=""):
        return "session-test"

    async def owns_session(self, session_id, user_id):
        return session_id == "session-test"

    async def send_message(self, session_id, content):
        yield f"Echo: {content}"


@pytest.fixture(autouse=True)
def configured(monkeypatch):
    monkeypatch.setattr(settings, "api_bearer_token", PASSWORD)
    monkeypatch.setattr(settings, "session_secret", "")
    monkeypatch.setattr(settings, "session_cookie_secure", False)
    monkeypatch.setattr(chat_api, "chat_sessions", FakeChatSessions())
    auth_api._failures.clear()


@pytest.fixture
def client():
    with TestClient(app) as http:
        yield http


def _login(client, password=PASSWORD):
    return client.post("/api/auth/login", json={"password": password})


def test_login_sets_httponly_strict_cookie_and_returns_csrf(client, monkeypatch):
    monkeypatch.setattr(settings, "session_cookie_secure", True)
    response = _login(client)

    assert response.status_code == 200
    cookie = response.headers["set-cookie"].lower()
    assert "httponly" in cookie and "secure" in cookie
    assert "samesite=strict" in cookie and "path=/api" in cookie
    body = response.json()
    assert body["csrf_token"]
    assert PASSWORD not in response.text


def test_wrong_password_is_rejected_without_cookie(client):
    response = _login(client, "nope")
    assert response.status_code == 401
    assert "set-cookie" not in response.headers


def test_login_is_rate_limited_even_for_the_right_password(client):
    for _ in range(settings.login_max_failures):
        assert _login(client, "nope").status_code == 401
    locked = _login(client)
    assert locked.status_code == 429
    assert int(locked.headers["Retry-After"]) >= 1


def test_cookie_session_reads_me_and_requires_csrf_for_writes(client):
    csrf = _login(client).json()["csrf_token"]

    assert client.get("/api/auth/me").json()["csrf_token"] == csrf
    assert client.post("/api/chat/session").status_code == 403
    assert client.post("/api/chat/session", headers={"X-CSRF-Token": "wrong"}).status_code == 403
    ok = client.post("/api/chat/session", headers={"X-CSRF-Token": csrf})
    assert ok.status_code == 200 and ok.json() == {"session_id": "session-test"}


def test_bearer_requests_need_no_csrf_and_have_no_session(client):
    headers = {"Authorization": f"Bearer {PASSWORD}"}
    assert client.post("/api/chat/session", headers=headers).status_code == 200
    me = client.get("/api/auth/me", headers=headers).json()
    assert me["csrf_token"] is None


def test_requests_without_credentials_or_with_bad_cookie_get_401(client):
    assert client.get("/api/auth/me").status_code == 401
    client.cookies.set(auth.SESSION_COOKIE, "garbage", path="/api")
    assert client.get("/api/auth/me").status_code == 401


def test_tampered_and_expired_sessions_are_rejected():
    user = settings.default_user_id
    token = auth.create_session_token(user)
    assert auth.session_user(token) == user
    assert auth.session_user(token[:-1] + ("0" if token[-1] != "0" else "1")) is None
    other = auth.create_session_token(uuid.uuid4()).split(".")
    forged = ".".join([str(user), other[1], other[2]])
    assert auth.session_user(forged) is None
    assert auth.session_user(token, now=time.time() + settings.session_ttl_seconds + 5) is None


def test_session_secret_change_invalidates_sessions(monkeypatch):
    token = auth.create_session_token(settings.default_user_id)
    monkeypatch.setattr(settings, "session_secret", "rotated")
    assert auth.session_user(token) is None


def test_logout_clears_cookie(client):
    _login(client)
    assert client.post("/api/auth/logout").status_code == 200
    assert client.get("/api/auth/me").status_code == 401


def test_websocket_accepts_cookie_without_auth_frame(client):
    _login(client)
    with client.websocket_connect("/api/chat/session/session-test/messages") as ws:
        ws.send_json({"content": "hi"})
        assert ws.receive_json() == {"type": "token", "content": "Echo: hi"}
        assert ws.receive_json() == {"type": "message_complete"}


def test_websocket_refuses_cross_origin_cookie_use(client):
    _login(client)
    with client.websocket_connect(
        "/api/chat/session/session-test/messages", headers={"origin": "https://evil.example"}
    ) as ws:
        with pytest.raises(WebSocketDisconnect) as closed:
            ws.receive_json()
    assert closed.value.code == 4403
