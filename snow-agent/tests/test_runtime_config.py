from __future__ import annotations

import pytest_asyncio
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient

from app.runtime_config import router
from app.settings import settings


@pytest_asyncio.fixture
async def client(monkeypatch):
    monkeypatch.setattr(settings, "api_bearer_token", "test-token")
    app = FastAPI()
    app.include_router(router)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as http:
        yield http


async def test_config_requires_auth(client):
    assert (await client.get("/api/config")).status_code == 401


async def test_config_exposes_booking_flag(client, monkeypatch):
    headers = {"Authorization": "Bearer test-token"}
    monkeypatch.setattr(settings, "booking_enabled", False)
    monkeypatch.setattr(settings, "telegram_bot_username", "@SnowBot")
    assert (await client.get("/api/config", headers=headers)).json() == {
        "features": {"booking_enabled": False},
        "telegram_bot_username": "SnowBot",
    }
    monkeypatch.setattr(settings, "telegram_bot_username", "")
    assert (await client.get("/api/config", headers=headers)).json()["telegram_bot_username"] is None
    monkeypatch.setattr(settings, "booking_enabled", True)
    assert (await client.get("/api/config", headers=headers)).json()["features"]["booking_enabled"] is True
