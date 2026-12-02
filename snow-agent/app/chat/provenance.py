"""Source and age metadata for chat tool results, so the UI can show where a fact came from.

Only the tool name, a source category and a timestamp leave this module; tool output
itself is never forwarded to the browser.
"""

from __future__ import annotations

import json
from collections.abc import Awaitable, Callable
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select

from app.db.models.weekly_run import WeeklyRun
from app.db.session import AsyncSessionLocal

LIVE_TOOLS = {"fetch_live_snow", "search_flights_readonly", "search_hotels_readonly"}
WEEKLY_RUN_TOOLS = {"filter_results", "get_historical_reliability"}

RunAsOfLoader = Callable[[str], Awaitable[datetime | None]]


async def latest_run_as_of(mode: str) -> datetime | None:
    """Completion time of the latest completed weekly run for ``mode``."""
    async with AsyncSessionLocal() as session:
        run = (
            await session.execute(
                select(WeeklyRun)
                .where(WeeklyRun.status == "complete", WeeklyRun.mode == mode)
                .order_by(WeeklyRun.run_date.desc(), WeeklyRun.started_at.desc())
                .limit(1)
            )
        ).scalars().first()
    return run.completed_at if run else None


def _iso(value: datetime | None) -> str | None:
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.isoformat()


def _webcam_captured_at(content: Any) -> str | None:
    try:
        captured = json.loads(content).get("captured_at")
    except (AttributeError, TypeError, ValueError):
        return None
    return captured if isinstance(captured, str) else None


async def tool_provenance(
    name: str | None,
    content: Any,
    *,
    errored: bool,
    mode_loader: Callable[[], Awaitable[str]],
    run_as_of: RunAsOfLoader,
    now: datetime | None = None,
) -> dict[str, Any] | None:
    """Describe where a tool result came from, or None for tools that are not data sources."""
    if name in LIVE_TOOLS or name == "fetch_webcam" or name in WEEKLY_RUN_TOOLS:
        event: dict[str, Any] = {"type": "tool_result", "name": name}
    else:
        return None
    if errored:
        return {**event, "source": "unavailable", "as_of": None}
    if name in LIVE_TOOLS:
        return {**event, "source": "live", "as_of": _iso(now or datetime.now(timezone.utc))}
    if name == "fetch_webcam":
        return {**event, "source": "webcam", "as_of": _webcam_captured_at(content)}
    completed = await run_as_of(await mode_loader())
    return {
        **event,
        "source": "weekly_run" if completed else "unavailable",
        "as_of": _iso(completed),
    }
