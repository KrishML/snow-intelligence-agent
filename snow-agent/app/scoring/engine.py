from __future__ import annotations

from typing import TYPE_CHECKING

from app.scoring import config as sc
from app.scoring.schemas import (
    DayForecast,
    GateInput,
    GateResult,
    ScoreInput,
    ScoreResult,
)
from app.settings import settings


# ---------------------------------------------------------------------------
# Gate logic
# ---------------------------------------------------------------------------

def apply_gate(input: GateInput) -> GateResult:
    """Apply mode-specific exclusion gates in priority order.

    Priority:
    1. Outside season window             → outside_season
    2. Snow depth below mode threshold   → depth_below_threshold
    3. Sports mode with no open run      → no_open_run (status == 'closed')
    4. Rain in 5-day forecast            → rain_in_forecast
    5. Warm temperature in 5-day forecast → warm_temperature_forecast

    Returns immediately on the first failing condition.
    Collects near-miss flags and penalties if gates pass.
    """
    flags: list[str] = []
    penalty: int = 0

    # 1. Season window gate (T1.4)
    if input.as_of_date is not None or input.season_open is not None or input.season_close is not None:
        check_date = input.as_of_date or (input.forecast_days[0].date if input.forecast_days else None)
        if check_date is not None and not sc.is_within_season(check_date, input.season_open, input.season_close):
            return GateResult(passed=False, reason="outside_season", open_run_status=input.open_run_status)

    # 2. Depth gate
    threshold = (
        settings.sports_depth_gate_cm
        if input.mode == "sports"
        else settings.tourism_depth_gate_cm
    )
    if input.snow_depth_cm < threshold:
        return GateResult(passed=False, reason="depth_below_threshold", open_run_status=input.open_run_status)

    # 3. Open run gate (sports only, T1.3)
    open_run_status = input.open_run_status
    if input.has_open_run is False or open_run_status == "closed":
        open_run_status = "closed"
        if input.mode == "sports":
            return GateResult(passed=False, reason="no_open_run", open_run_status="closed")
    elif input.has_open_run is True or open_run_status == "open":
        open_run_status = "open"
    else:
        open_run_status = "unknown"
        if input.mode == "sports":
            flags.append("unknown_open_run")
            penalty += sc.UNKNOWN_RUN_PENALTY

    # 4. Rain forecast gate
    rain_threshold = settings.forecast_rain_exclude_threshold_mm
    if any(day.rain_sum_mm > rain_threshold for day in input.forecast_days):
        return GateResult(passed=False, reason="rain_in_forecast", open_run_status=open_run_status)

    for day in input.forecast_days:
        if max(0.0, rain_threshold - sc.NEAR_MISS_RAIN_DELTA_MM) <= day.rain_sum_mm <= rain_threshold and day.rain_sum_mm > 0:
            if "near_miss_rain" not in flags:
                flags.append("near_miss_rain")

    # 5. Warm temperature gate
    temp_threshold = settings.forecast_temp_exclude_threshold_c
    if any(day.temp_max_c > temp_threshold for day in input.forecast_days):
        return GateResult(passed=False, reason="warm_temperature_forecast", open_run_status=open_run_status)

    for day in input.forecast_days:
        if (temp_threshold - sc.NEAR_MISS_TEMP_DELTA_C) <= day.temp_max_c <= temp_threshold:
            if "near_miss_temp" not in flags:
                flags.append("near_miss_temp")

    return GateResult(
        passed=True,
        reason=None,
        open_run_status=open_run_status,
        flags=flags,
        score_penalty=penalty,
    )


# ---------------------------------------------------------------------------
# Scoring functions
# ---------------------------------------------------------------------------

def score_depth(depth_cm: float, mode: str) -> int:
    """Return depth score [0, 30] based on mode-specific bracket lookup.

    sports:  <20cm → 0, 20–39cm → 10, 40–59cm → 20, ≥60cm → 30
    tourism: <10cm → 0, 10–19cm → 10, 20–29cm → 20, ≥30cm  → 30
    """
    if mode == "sports":
        if depth_cm < 20:
            return 0
        elif depth_cm < 40:
            return 10
        elif depth_cm < 60:
            return 20
        else:
            return 30
    else:  # tourism
        if depth_cm < 10:
            return 0
        elif depth_cm < 20:
            return 10
        elif depth_cm < 30:
            return 20
        else:
            return 30


def score_forecast(days: list[DayForecast]) -> int:
    """Return forecast stability score [0, 25].

    Step 1 — detect conditions:
      has_rain  = any day with rain_sum_mm > 0.1
      has_warm  = any day with temp_max_c > 3.0
      has_snow  = any day with snowfall_sum_cm > 0
      is_stable = not has_rain and not has_warm

    Step 2 — priority-ordered base score:
      has_rain AND has_warm → 0
      has_rain only         → 0   (10 - 15, clamped)
      has_warm only         → 5   (15 - 10)
      is_stable             → 20
      else                  → 0

    Step 3 — snowfall bonus (only when is_stable and has_snow):
      base = min(base + 5, 25)

    Step 4 — clamp to [0, 25]
    """
    has_rain = any(day.rain_sum_mm > 0.1 for day in days)
    has_warm = any(day.temp_max_c > 3.0 for day in days)
    has_snow = any(day.snowfall_sum_cm > 0 for day in days)
    is_stable = not has_rain and not has_warm

    if has_rain and has_warm:
        base = 0
    elif has_rain:
        base = max(0, 10 - 15)  # 0
    elif has_warm:
        base = max(0, 15 - 10)  # 5
    elif is_stable:
        base = 20
    else:
        base = 0

    if is_stable and has_snow:
        base = min(base + 5, 25)

    return max(0, min(25, base))


def score_historical(reliability_pct: float) -> int:
    """Return historical reliability score [0, 25] as round(pct * 0.25)."""
    return max(0, min(25, round(reliability_pct * 0.25)))


def compute_score(input: ScoreInput) -> ScoreResult:
    """Compose all four score components into a ScoreResult."""
    depth_score = score_depth(input.snow_depth_cm, input.mode)
    forecast_score = score_forecast(input.forecast_days)
    historical_score = score_historical(input.historical_reliability_pct)
    qualitative_score = input.qualitative_score
    raw_total = depth_score + forecast_score + historical_score + qualitative_score
    penalised_total = raw_total - input.score_penalty
    total = max(0, min(100, penalised_total))
    return ScoreResult(
        score_version=input.score_version or sc.SCORE_VERSION,
        elevation_used_m=input.elevation_used_m,
        open_run_status=input.open_run_status,
        flags=input.flags,
        score_depth=depth_score,
        score_forecast=forecast_score,
        score_historical=historical_score,
        score_qualitative=qualitative_score,
        score_total=total,
    )
