"""Response models for the browser-facing API.

These feed the OpenAPI schema, from which the frontend generates its types, so a
field change here surfaces as a frontend compile error rather than a runtime surprise.
"""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel

Mode = Literal["sports", "tourism"]
PlanStatus = Literal["draft", "booked", "cancelled"]
WebcamClass = Literal["snow_good", "snow_poor", "no_snow", "camera_offline"]


class SessionInfo(BaseModel):
    user_id: str
    is_admin: bool
    # Present only for cookie sessions.
    csrf_token: str | None


class Features(BaseModel):
    booking_enabled: bool


class RuntimeConfig(BaseModel):
    features: Features
    # Bot to deep-link for Telegram linking; None when no bot is configured.
    telegram_bot_username: str | None


class Prefs(BaseModel):
    residence_city: str
    residence_country: str
    preferred_airports: list[str]
    origin_airport: str
    excluded_airlines: list[str]
    mode: Mode
    budget_total_gbp: str | None
    email: str | None
    telegram_chat_id: str | None
    onboarded: bool


class TelegramLink(BaseModel):
    code: str
    expires_in_seconds: int


class City(BaseModel):
    city: str
    country: str
    airports: list[str]


class Plan(BaseModel):
    id: str
    plan_number: int | None
    forked_from_id: str | None
    session_id: str
    resort_id: str
    resort_name: str | None
    outbound_date: str
    return_date: str
    flight_option: dict[str, Any] | None
    hotel_option: dict[str, Any] | None
    flight_total_gbp: str | None
    hotel_total_gbp: str | None
    total_estimated_gbp: str | None
    session_notes: str | None
    status: PlanStatus
    delivery_errors: dict[str, str] | None
    created_at: str | None
    updated_at: str | None


class PlanComparison(BaseModel):
    plans: list[Plan]
    differing_fields: list[str]


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class RunSummary(BaseModel):
    id: str
    status: Literal["running", "complete", "failed"]
    mode: Mode
    run_date: str
    started_at: str | None
    completed_at: str | None
    resorts_checked: int | None
    resorts_passed: int | None
    # Only set on a running attempt.
    resorts_total: int | None = None


class ForecastDay(BaseModel):
    date: str
    temp_max_c: float | None = None
    rain_sum_mm: float | None = None
    snowfall_sum_cm: float | None = None


class ScoreParts(BaseModel):
    total: int | None
    depth: int | None
    forecast: int | None
    historical: int | None
    qualitative: int | None


class QualitativeSummary(BaseModel):
    summary: str | None
    sentiment: str | None
    negative_keywords: list[str]


class WebcamInfo(BaseModel):
    classification: WebcamClass
    description: str | None
    captured_at: str | None
    image_url: str | None


class WeeklyResort(BaseModel):
    rank: int | None
    resort_id: str
    name: str
    country: str
    region: str | None
    altitude_base_m: int
    nearest_airports: list[str]
    depth_cm: int | None
    temperature_c: float | None
    forecast_stable: bool | None
    historical_reliability_pct: float | None
    forecast_days: list[ForecastDay]
    score: ScoreParts
    qualitative: QualitativeSummary | None
    webcam: WebcamInfo | None


class ExcludedResort(BaseModel):
    resort_id: str
    name: str
    country: str
    reason: str | None
    reason_label: str
    depth_cm: int | None
    temperature_c: float | None


class Weekly(BaseModel):
    mode: Mode
    residence_city: str
    origin_airports: list[str]
    budget_total_gbp: str | None
    run: RunSummary | None
    last_updated: str | None
    latest_attempt: RunSummary | None
    partial_failure: bool
    errors: dict[str, Any]
    resorts: list[WeeklyResort]
    excluded: list[ExcludedResort]


class ResortInfo(BaseModel):
    id: str
    name: str
    country: str
    region: str | None
    mode: str
    altitude_base_m: int
    altitude_peak_m: int | None
    piste_count: int | None
    lift_count: int | None
    nearest_airports: list[str]
    has_webcam: bool


class QualitativeSource(BaseModel):
    source_type: str
    summary: str | None
    sentiment: str | None
    negative_keywords: list[str]
    created_at: str | None


class ResortDetail(BaseModel):
    resort: ResortInfo
    # Latest completed run for the user's mode; null before the first run.
    run: RunSummary | None
    outcome: Literal["ranked", "excluded", "not_scored"]
    rank: int | None
    depth_cm: int | None
    temperature_c: float | None
    forecast_stable: bool | None
    historical_reliability_pct: float | None
    score: ScoreParts | None
    forecast_days: list[ForecastDay]
    # Share of winter weekend days with enough snow, by year (string keys in JSON).
    reliability_by_year: dict[str, float]
    excluded_reason: str | None
    excluded_reason_label: str | None
    qualitative_sources: list[QualitativeSource]
    webcam_history: list[WebcamInfo]
