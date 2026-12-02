from __future__ import annotations

from scripts.export_openapi import OUTPUT, render


def test_frontend_schema_snapshot_is_current():
    """A response-model change must be exported so the frontend types follow it."""
    assert OUTPUT.read_text() == render(), (
        "frontend/openapi.json is stale. Run `python -m scripts.export_openapi` "
        "then `npm run gen:api` in frontend/."
    )


def test_browser_routes_declare_typed_responses():
    from app.main import app

    schema = app.openapi()
    for path, method in [
        ("/api/dashboard/weekly", "get"),
        ("/api/plans", "get"),
        ("/api/plans/{plan_id}", "get"),
        ("/api/user/prefs", "get"),
        ("/api/auth/me", "get"),
        ("/api/config", "get"),
    ]:
        content = schema["paths"][path][method]["responses"]["200"]["content"]["application/json"]
        assert "$ref" in content["schema"] or content["schema"].get("items", {}).get("$ref"), path
