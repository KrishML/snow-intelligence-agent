from __future__ import annotations

import json
import logging

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.logging_config import JsonFormatter
from app.request_id import HEADER, RequestIdMiddleware, request_id_var

logger = logging.getLogger("test.request_id")


def _client():
    app = FastAPI()
    app.add_middleware(RequestIdMiddleware)

    @app.get("/ping")
    async def ping():
        return {"request_id": request_id_var.get()}

    return TestClient(app)


def test_generates_an_id_and_echoes_it():
    response = _client().get("/ping")
    assert response.headers[HEADER] == response.json()["request_id"]
    assert len(response.headers[HEADER]) == 32


def test_keeps_a_valid_client_id_and_replaces_a_bad_one():
    client = _client()
    assert client.get("/ping", headers={HEADER: "abc-123_X"}).headers[HEADER] == "abc-123_X"
    bad = client.get("/ping", headers={HEADER: "evil\tvalue with spaces"}).headers[HEADER]
    assert bad != "evil\tvalue with spaces" and len(bad) == 32
    assert client.get("/ping", headers={HEADER: "x" * 65}).headers[HEADER] != "x" * 65


def test_log_lines_carry_the_request_id_only_inside_a_request():
    record = logger.makeRecord("test", logging.INFO, "f", 1, "hello", (), None)
    assert "request_id" not in json.loads(JsonFormatter().format(record))
    token = request_id_var.set("rid-1")
    try:
        assert json.loads(JsonFormatter().format(record))["request_id"] == "rid-1"
    finally:
        request_id_var.reset(token)
