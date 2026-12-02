"""Runtime configuration and feature flags for the UI."""

from __future__ import annotations

import uuid
from typing import Annotated, Any

from fastapi import APIRouter, Depends

from app.api_models import RuntimeConfig
from app.auth import require_user
from app.settings import settings

router = APIRouter()


@router.get("/api/config", response_model=RuntimeConfig)
async def runtime_config(
    user_id: Annotated[uuid.UUID, Depends(require_user)],
) -> dict[str, Any]:
    return {
        "features": {"booking_enabled": settings.booking_enabled},
        "telegram_bot_username": settings.telegram_bot_username.lstrip("@") or None,
    }
