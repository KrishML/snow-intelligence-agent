"""Collects Content-Security-Policy violation reports sent by browsers."""

from __future__ import annotations

import json
import logging

from fastapi import APIRouter, Request, Response

logger = logging.getLogger(__name__)
router = APIRouter()
MAX_REPORT_BYTES = 8192


@router.post("/api/csp-report", status_code=204)
async def csp_report(request: Request) -> Response:
    # Browsers send this without credentials, so it is unauthenticated and strictly bounded.
    body = await request.body()
    if len(body) <= MAX_REPORT_BYTES:
        try:
            report = json.loads(body).get("csp-report", {})
            logger.warning(
                "CSP violation",
                extra={
                    "blocked_uri": str(report.get("blocked-uri", ""))[:300],
                    "violated_directive": str(report.get("violated-directive", ""))[:100],
                    "document_uri": str(report.get("document-uri", ""))[:300],
                },
            )
        except (ValueError, AttributeError):
            pass
    return Response(status_code=204)
