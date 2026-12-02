"""Cache-only dashboard queries; nothing here calls an external provider."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.qualitative_signal import QualitativeSignal
from app.db.models.resort import Resort
from app.db.models.snow_score import SnowScore
from app.db.models.webcam_snapshot import WebcamSnapshot
from app.db.models.weekly_run import WeeklyRun
from app.prefs.service import Preferences
from app.settings import settings

TOP_N = 10
# A "running" record older than this is treated as a crashed run, not a live one.
STALE_RUN_AFTER = timedelta(minutes=45)


def _iso(value: datetime | None) -> str | None:
    return value.isoformat() if value else None


# Plain-language text for the gate_failure_reason codes written by the scoring engine.
GATE_REASON_LABELS = {
    "outside_season": "Outside the resort's season",
    "depth_below_threshold": "Not enough snow depth",
    "no_open_run": "No open runs",
    "rain_in_forecast": "Rain forecast",
    "warm_temperature_forecast": "Warm temperatures forecast",
}


def _run_summary(run: WeeklyRun) -> dict[str, Any]:
    return {
        "resorts_checked": run.resorts_checked,
        "resorts_passed": run.resorts_passed,
        "id": str(run.id),
        "status": run.status,
        "mode": run.mode,
        "run_date": run.run_date.isoformat(),
        "started_at": _iso(run.started_at),
        "completed_at": _iso(run.completed_at),
    }


async def _latest_runs(
    session: AsyncSession, mode: str
) -> tuple[WeeklyRun | None, WeeklyRun | None]:
    """Return (latest completed run, latest attempt of any status) for a mode."""
    order = (WeeklyRun.run_date.desc(), WeeklyRun.started_at.desc())
    complete = (
        await session.execute(
            select(WeeklyRun)
            .where(WeeklyRun.mode == mode, WeeklyRun.status == "complete")
            .order_by(*order)
            .limit(1)
        )
    ).scalars().first()
    attempt = (
        await session.execute(
            select(WeeklyRun).where(WeeklyRun.mode == mode).order_by(*order).limit(1)
        )
    ).scalars().first()
    return complete, attempt


def _first_per_resort(rows, attribute: str = "resort_id") -> dict[uuid.UUID, Any]:
    first: dict[uuid.UUID, Any] = {}
    for row in rows:
        first.setdefault(getattr(row, attribute), row)
    return first


def _forecast_days(detail: Any) -> list[dict[str, Any]]:
    days = detail.get("days") if isinstance(detail, dict) else None
    return list(days) if isinstance(days, list) else []


async def _active_resort_count(session: AsyncSession, mode: str) -> int:
    return (
        await session.execute(
            select(func.count())
            .select_from(Resort)
            .where(Resort.is_active.is_(True), Resort.mode.in_([mode, "both"]))
        )
    ).scalar_one()


async def weekly_dashboard(
    session: AsyncSession, prefs: Preferences
) -> dict[str, Any]:
    complete, attempt = await _latest_runs(session, prefs.mode)
    base: dict[str, Any] = {
        "mode": prefs.mode,
        "residence_city": prefs.residence_city,
        "origin_airports": prefs.preferred_airports,
        "budget_total_gbp": (
            str(prefs.budget_total_gbp) if prefs.budget_total_gbp is not None else None
        ),
        "run": _run_summary(complete) if complete else None,
        "last_updated": _iso(complete.completed_at) if complete else None,
        "latest_attempt": None,
        "partial_failure": False,
        "errors": {},
        "resorts": [],
        "excluded": [],
    }
    # Surface a newer failed or in-progress attempt instead of hiding it behind old data.
    if attempt is not None and (complete is None or attempt.id != complete.id):
        base["latest_attempt"] = _run_summary(attempt)
        if attempt.status == "running":
            base["latest_attempt"]["resorts_total"] = await _active_resort_count(
                session, prefs.mode
            )
    if complete is None:
        return base

    errors = complete.error_log if isinstance(complete.error_log, dict) else {}
    base["errors"] = {str(key): value for key, value in errors.items()}
    base["partial_failure"] = bool(errors)

    excluded = (
        await session.execute(
            select(SnowScore, Resort)
            .join(Resort, Resort.id == SnowScore.resort_id)
            .where(
                SnowScore.weekly_run_id == complete.id,
                SnowScore.passed_gate.is_(False),
            )
            .order_by(Resort.name.asc())
        )
    ).all()
    base["excluded"] = [
        {
            "resort_id": str(resort.id),
            "name": resort.name,
            "country": resort.country,
            "reason": score.gate_failure_reason,
            "reason_label": GATE_REASON_LABELS.get(
                score.gate_failure_reason or "", "Did not meet the snow criteria"
            ),
            "depth_cm": score.depth_cm,
            "temperature_c": score.temperature_c,
        }
        for score, resort in excluded
    ]

    rows = (
        await session.execute(
            select(SnowScore, Resort)
            .join(Resort, Resort.id == SnowScore.resort_id)
            .where(
                SnowScore.weekly_run_id == complete.id,
                SnowScore.passed_gate.is_(True),
                SnowScore.rank.is_not(None),
            )
            .order_by(SnowScore.rank.asc())
            .limit(TOP_N)
        )
    ).all()
    resort_ids = [resort.id for _, resort in rows]
    if not resort_ids:
        return base

    signals = _first_per_resort(
        (
            await session.execute(
                select(QualitativeSignal)
                .where(
                    QualitativeSignal.weekly_run_id == complete.id,
                    QualitativeSignal.resort_id.in_(resort_ids),
                )
                .order_by(QualitativeSignal.created_at.desc())
            )
        ).scalars()
    )
    webcams = _first_per_resort(
        (
            await session.execute(
                select(WebcamSnapshot)
                .where(
                    WebcamSnapshot.weekly_run_id == complete.id,
                    WebcamSnapshot.resort_id.in_(resort_ids),
                )
                .order_by(WebcamSnapshot.captured_at.desc())
            )
        ).scalars()
    )

    for score, resort in rows:
        signal = signals.get(resort.id)
        webcam = webcams.get(resort.id)
        base["resorts"].append(
            {
                "rank": score.rank,
                "resort_id": str(resort.id),
                "name": resort.name,
                "country": resort.country,
                "region": resort.region,
                "altitude_base_m": resort.altitude_base_m,
                "nearest_airports": list(resort.nearest_airports),
                "depth_cm": score.depth_cm,
                "temperature_c": score.temperature_c,
                "forecast_stable": score.forecast_stable,
                "historical_reliability_pct": score.historical_reliability_pct,
                "forecast_days": _forecast_days(score.forecast_detail),
                "score": {
                    "total": score.score_total,
                    "depth": score.score_depth,
                    "forecast": score.score_forecast,
                    "historical": score.score_historical,
                    "qualitative": score.score_qualitative,
                },
                "qualitative": (
                    {
                        "summary": signal.summary,
                        "sentiment": signal.sentiment,
                        "negative_keywords": list(signal.negative_keywords or []),
                    }
                    if signal
                    else None
                ),
                "webcam": (
                    {
                        "classification": webcam.classification,
                        "description": webcam.description,
                        "captured_at": _iso(webcam.captured_at),
                        "image_url": (
                            f"/api/dashboard/webcams/{webcam.id}"
                            if webcam.file_path
                            else None
                        ),
                    }
                    if webcam
                    else None
                ),
            }
        )
    return base


async def resort_detail(
    session: AsyncSession, resort_id: uuid.UUID, mode: str
) -> dict[str, Any] | None:
    """Everything the resort page shows, from stored data only."""
    resort = await session.get(Resort, resort_id)
    if resort is None:
        return None
    complete, _ = await _latest_runs(session, mode)
    score = None
    if complete is not None:
        score = (
            await session.execute(
                select(SnowScore).where(
                    SnowScore.weekly_run_id == complete.id, SnowScore.resort_id == resort.id
                )
            )
        ).scalars().first()
        signals = (
            await session.execute(
                select(QualitativeSignal)
                .where(
                    QualitativeSignal.weekly_run_id == complete.id,
                    QualitativeSignal.resort_id == resort.id,
                )
                .order_by(QualitativeSignal.created_at.desc())
                .limit(10)
            )
        ).scalars().all()
    else:
        signals = []
    snapshots = (
        await session.execute(
            select(WebcamSnapshot)
            .where(WebcamSnapshot.resort_id == resort.id)
            .order_by(WebcamSnapshot.captured_at.desc())
            .limit(8)
        )
    ).scalars().all()

    if score is None:
        outcome = "not_scored"
    elif score.passed_gate:
        outcome = "ranked"
    else:
        outcome = "excluded"
    historical = (score.forecast_detail or {}).get("historical", {}) if score else {}
    by_year = historical.get("by_year") if isinstance(historical, dict) else None
    reason = score.gate_failure_reason if score and outcome == "excluded" else None
    return {
        "resort": {
            "id": str(resort.id),
            "name": resort.name,
            "country": resort.country,
            "region": resort.region,
            "mode": resort.mode,
            "altitude_base_m": resort.altitude_base_m,
            "altitude_peak_m": resort.altitude_peak_m,
            "piste_count": resort.piste_count,
            "lift_count": resort.lift_count,
            "nearest_airports": list(resort.nearest_airports),
            "has_webcam": bool(resort.webcam_url),
        },
        "run": _run_summary(complete) if complete else None,
        "outcome": outcome,
        "rank": score.rank if score and outcome == "ranked" else None,
        "depth_cm": score.depth_cm if score else None,
        "temperature_c": score.temperature_c if score else None,
        "forecast_stable": score.forecast_stable if score else None,
        "historical_reliability_pct": score.historical_reliability_pct if score else None,
        "score": (
            {
                "total": score.score_total,
                "depth": score.score_depth,
                "forecast": score.score_forecast,
                "historical": score.score_historical,
                "qualitative": score.score_qualitative,
            }
            if score and outcome == "ranked"
            else None
        ),
        "forecast_days": _forecast_days(score.forecast_detail) if score else [],
        "reliability_by_year": (
            {str(year): float(value) for year, value in by_year.items()}
            if isinstance(by_year, dict)
            else {}
        ),
        "excluded_reason": reason,
        "excluded_reason_label": (
            GATE_REASON_LABELS.get(reason or "", "Did not meet the snow criteria")
            if outcome == "excluded"
            else None
        ),
        "qualitative_sources": [
            {
                "source_type": signal.source_type,
                "summary": signal.summary,
                "sentiment": signal.sentiment,
                "negative_keywords": list(signal.negative_keywords or []),
                "created_at": _iso(signal.created_at),
            }
            for signal in signals
        ],
        "webcam_history": [
            {
                "classification": snapshot.classification,
                "description": snapshot.description,
                "captured_at": _iso(snapshot.captured_at),
                "image_url": f"/api/dashboard/webcams/{snapshot.id}" if snapshot.file_path else None,
            }
            for snapshot in snapshots
        ],
    }


async def list_resorts(session: AsyncSession, mode: str | None) -> list[dict[str, Any]]:
    query = select(Resort).order_by(Resort.country, Resort.name)
    if mode in ("sports", "tourism"):
        query = query.where(Resort.mode.in_([mode, "both"]))
    resorts = (await session.execute(query)).scalars().all()
    return [
        {
            "id": str(r.id),
            "name": r.name,
            "country": r.country,
            "region": r.region,
            "mode": r.mode,
            "altitude_base_m": r.altitude_base_m,
            "altitude_peak_m": r.altitude_peak_m,
            "piste_count": r.piste_count,
            "lift_count": r.lift_count,
            "nearest_airports": list(r.nearest_airports),
            "is_active": r.is_active,
            "has_webcam": bool(r.webcam_url),
        }
        for r in resorts
    ]


async def running_run(
    session: AsyncSession, mode: str
) -> WeeklyRun | None:
    """Return a recent in-progress run for the mode, ignoring stale records."""
    cutoff = datetime.now(timezone.utc).replace(tzinfo=None) - STALE_RUN_AFTER
    return (
        await session.execute(
            select(WeeklyRun)
            .where(
                WeeklyRun.mode == mode,
                WeeklyRun.status == "running",
                WeeklyRun.started_at >= cutoff,
            )
            .limit(1)
        )
    ).scalars().first()


async def get_webcam_snapshot(
    session: AsyncSession, snapshot_id: uuid.UUID
) -> WebcamSnapshot | None:
    return await session.get(WebcamSnapshot, snapshot_id)


def estimated_completion() -> datetime:
    return datetime.now(timezone.utc) + timedelta(
        minutes=settings.weekly_run_estimated_minutes
    )
