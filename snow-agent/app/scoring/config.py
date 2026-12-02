"""Versioned scoring configuration for Snow Intelligence Agent (M1)."""

from __future__ import annotations

from datetime import date

# ---------------------------------------------------------------------------
# Scoring Version
# ---------------------------------------------------------------------------
SCORE_VERSION = "v1.0"

# ---------------------------------------------------------------------------
# Component maximums (Components sum to exactly 100 uncapped)
# ---------------------------------------------------------------------------
DEPTH_MAX = 30
FORECAST_MAX = 25
HISTORICAL_MAX = 25
QUALITATIVE_MAX = 20

# ---------------------------------------------------------------------------
# Gate thresholds
# ---------------------------------------------------------------------------
SPORTS_DEPTH_GATE_CM = 40
TOURISM_DEPTH_GATE_CM = 15

FORECAST_RAIN_EXCLUDE_THRESHOLD_MM = 0.1
FORECAST_TEMP_EXCLUDE_THRESHOLD_C = 3.0

# Near-miss thresholds for logging and flags
NEAR_MISS_TEMP_DELTA_C = 1.0  # Within 1.0°C of threshold
NEAR_MISS_RAIN_DELTA_MM = 0.5  # Within 0.5mm of threshold

# Open-run penalty
UNKNOWN_RUN_PENALTY = 5  # Points deducted when open run status is unknown

# ---------------------------------------------------------------------------
# Season defaults
# ---------------------------------------------------------------------------
DEFAULT_SEASON_OPEN = "11-15"   # November 15
DEFAULT_SEASON_CLOSE = "04-30"  # April 30
WINTER_MONTHS = (11, 12, 1, 2, 3)


def is_within_season(
    check_date: date,
    season_open: str | None = None,
    season_close: str | None = None,
) -> bool:
    """Return True if check_date is within [season_open, season_close].

    Format of season_open / season_close is 'MM-DD'.
    Handles seasons that cross New Year's Day (e.g. 11-15 to 04-30).
    """
    open_str = season_open or DEFAULT_SEASON_OPEN
    close_str = season_close or DEFAULT_SEASON_CLOSE

    try:
        open_m, open_d = map(int, open_str.split("-"))
        close_m, close_d = map(int, close_str.split("-"))
    except (ValueError, AttributeError):
        return True

    month_day = (check_date.month, check_date.day)
    open_tuple = (open_m, open_d)
    close_tuple = (close_m, close_d)

    if open_tuple <= close_tuple:
        # Same calendar year season (e.g. 01-15 to 03-31)
        return open_tuple <= month_day <= close_tuple
    else:
        # Cross-year season (e.g. 11-15 to 04-30)
        return month_day >= open_tuple or month_day <= close_tuple
