from __future__ import annotations

import logging

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.csp_report import MAX_REPORT_BYTES, router

app = FastAPI()
app.include_router(router)


def test_report_is_logged_without_authentication(caplog):
    body = {"csp-report": {"blocked-uri": "https://evil.example/x.js", "violated-directive": "script-src"}}
    with caplog.at_level(logging.WARNING):
        response = TestClient(app).post("/api/csp-report", json=body)
    assert response.status_code == 204
    record = next(r for r in caplog.records if r.message == "CSP violation")
    assert record.blocked_uri == "https://evil.example/x.js"
    assert record.violated_directive == "script-src"


def test_malformed_and_oversized_reports_are_ignored_quietly(caplog):
    client = TestClient(app)
    with caplog.at_level(logging.WARNING):
        assert client.post("/api/csp-report", content=b"not json").status_code == 204
        assert client.post("/api/csp-report", content=b"{" + b" " * MAX_REPORT_BYTES + b"}").status_code == 204
    assert not [r for r in caplog.records if r.message == "CSP violation"]
