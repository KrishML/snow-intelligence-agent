from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from types import SimpleNamespace

from fastapi.testclient import TestClient
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage

from app.chat import api
from app.chat.session import ChatSession
from app.main import app
from app.settings import settings

USER = uuid.UUID("00000000-0000-0000-0000-000000000001")
RUN_DONE = datetime(2026, 12, 1, 18, 0)


def _session(messages=None):
    async def run_as_of(mode):
        return RUN_DONE if mode == "sports" else None

    async def prefs_get(user_id):
        return SimpleNamespace(mode="sports")

    async def load_messages(session_id):
        return messages or []

    return ChatSession(
        memory_system=SimpleNamespace(),
        prefs_service=SimpleNamespace(get=prefs_get),
        store=SimpleNamespace(load_messages=load_messages),
        run_as_of_loader=run_as_of,
    )


async def _events(session, name, content="{}", status="success"):
    message = ToolMessage(content=content, name=name, tool_call_id="t", status=status)
    return [item async for item in session._events_for(message, USER)]


async def test_live_tools_report_live_source_with_a_timestamp():
    for name in ("fetch_live_snow", "search_flights_readonly", "search_hotels_readonly"):
        [event] = await _events(_session(), name)
        assert event["type"] == "tool_result" and event["name"] == name
        assert event["source"] == "live"
        assert datetime.fromisoformat(event["as_of"]).tzinfo is not None


async def test_weekly_run_tools_report_the_run_completion_time():
    [event] = await _events(_session(), "filter_results", "[]")
    assert event == {
        "type": "tool_result",
        "name": "filter_results",
        "source": "weekly_run",
        "as_of": RUN_DONE.replace(tzinfo=timezone.utc).isoformat(),
    }


async def test_webcam_reports_capture_time_and_bad_output_is_tolerated():
    [event] = await _events(_session(), "fetch_webcam", json.dumps({"captured_at": "2026-12-02T08:00:00+00:00"}))
    assert event["source"] == "webcam" and event["as_of"] == "2026-12-02T08:00:00+00:00"
    [broken] = await _events(_session(), "fetch_webcam", "not json")
    assert broken["as_of"] is None


async def test_failed_or_missing_data_is_marked_unavailable():
    [errored] = await _events(_session(), "fetch_live_snow", "boom", status="error")
    assert errored["source"] == "unavailable" and errored["as_of"] is None

    session = _session()
    session._prefs = SimpleNamespace(get=lambda user_id: _tourism())
    [no_run] = await _events(session, "get_historical_reliability")
    assert no_run["source"] == "unavailable"


async def _tourism():
    return SimpleNamespace(mode="tourism")


async def test_non_data_tools_emit_nothing():
    assert await _events(_session(), "some_other_tool") == []


async def test_history_returns_only_completed_text_turns():
    messages = [
        HumanMessage(content="Where is best?"),
        AIMessage(content="", tool_calls=[{"name": "filter_results", "args": {}, "id": "1"}]),
        ToolMessage(content="[]", name="filter_results", tool_call_id="1"),
        AIMessage(content="Kitzbuhel."),
    ]
    assert await _session(messages).history("s") == [
        {"role": "user", "content": "Where is best?"},
        {"role": "assistant", "content": "Kitzbuhel."},
    ]


class FakeSessions:
    def __init__(self):
        self.sent = []

    async def owns_session(self, session_id, user_id):
        return session_id == "mine"

    async def history(self, session_id):
        return [{"role": "user", "content": "hi"}]

    async def send_message(self, session_id, content):
        self.sent.append(content)
        yield "ok"


def test_history_endpoint_is_owner_scoped_and_authenticated(monkeypatch):
    monkeypatch.setattr(settings, "api_bearer_token", "test-token")
    monkeypatch.setattr(api, "chat_sessions", FakeSessions())
    headers = {"Authorization": "Bearer test-token"}
    with TestClient(app) as client:
        assert client.get("/api/chat/session/mine/history").status_code == 401
        assert client.get("/api/chat/session/other/history", headers=headers).status_code == 404
        ok = client.get("/api/chat/session/mine/history", headers=headers)
    assert ok.json() == [{"role": "user", "content": "hi"}]


def test_websocket_rejects_over_long_messages_without_calling_the_agent(monkeypatch):
    monkeypatch.setattr(settings, "api_bearer_token", "test-token")
    fake = FakeSessions()
    monkeypatch.setattr(api, "chat_sessions", fake)
    with TestClient(app) as client:
        with client.websocket_connect(
            "/api/chat/session/mine/messages", headers={"Authorization": "Bearer test-token"}
        ) as ws:
            ws.send_json({"content": "x" * (api.MAX_MESSAGE_CHARS + 1)})
            assert ws.receive_json()["type"] == "error"
            ws.send_json({"content": "fine"})
            assert ws.receive_json() == {"type": "token", "content": "ok"}
    assert fake.sent == ["fine"]
