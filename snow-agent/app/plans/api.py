"""Trip plan routes; every query is scoped to the authenticated user."""

from __future__ import annotations

import uuid
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.encoders import jsonable_encoder
from sqlalchemy import select

from app.api_models import Plan, PlanComparison
from app.auth import require_user
from app.db.models.resort import Resort
from app.db.models.trip_plan import TripPlan
from app.db.session import AsyncSessionLocal
from app.plans.service import next_plan_number, plan_payload, resort_names

router = APIRouter()


@router.get("/api/plans", response_model=list[Plan])
async def list_plans(
    user_id: Annotated[uuid.UUID, Depends(require_user)],
    status: Annotated[Literal["draft", "booked", "cancelled"] | None, Query()] = None,
) -> list[dict[str, Any]]:
    query = select(TripPlan).where(TripPlan.user_id == user_id)
    if status is not None:
        query = query.where(TripPlan.status == status)
    async with AsyncSessionLocal() as session:
        plans = (
            await session.execute(query.order_by(TripPlan.created_at.desc()))
        ).scalars().all()
        names = await resort_names(session, {plan.resort_id for plan in plans})
    return [jsonable_encoder(plan_payload(p, names.get(p.resort_id))) for p in plans]


async def _owned_plan(session, plan_id: uuid.UUID, user_id: uuid.UUID) -> TripPlan:
    plan = await session.get(TripPlan, plan_id)
    # A foreign plan is reported as missing so IDs cannot be probed.
    if plan is None or plan.user_id != user_id:
        raise HTTPException(status_code=404, detail="Plan not found.")
    return plan


# Fields shown side by side when comparing plans.
_COMPARE_FIELDS = (
    "resort_name",
    "outbound_date",
    "return_date",
    "flight_total_gbp",
    "hotel_total_gbp",
    "total_estimated_gbp",
    "status",
)


@router.get("/api/plans/compare", response_model=PlanComparison)
async def compare_plans(
    ids: Annotated[list[uuid.UUID], Query(min_length=2, max_length=3)],
    user_id: Annotated[uuid.UUID, Depends(require_user)],
) -> dict[str, Any]:
    if len(set(ids)) != len(ids):
        raise HTTPException(status_code=422, detail="Choose different plans to compare.")
    async with AsyncSessionLocal() as session:
        plans = [await _owned_plan(session, plan_id, user_id) for plan_id in ids]
        names = await resort_names(session, {plan.resort_id for plan in plans})
    payloads = [jsonable_encoder(plan_payload(p, names.get(p.resort_id))) for p in plans]
    differing = [
        field
        for field in _COMPARE_FIELDS
        if len({str(payload[field]) for payload in payloads}) > 1
    ]
    return {"plans": payloads, "differing_fields": differing}


@router.get("/api/plans/{plan_id}", response_model=Plan)
async def get_plan(
    plan_id: uuid.UUID,
    user_id: Annotated[uuid.UUID, Depends(require_user)],
) -> dict[str, Any]:
    async with AsyncSessionLocal() as session:
        plan = await _owned_plan(session, plan_id, user_id)
        resort = await session.get(Resort, plan.resort_id)
    return jsonable_encoder(plan_payload(plan, resort.name if resort else None))


@router.delete("/api/plans/{plan_id}", response_model=Plan)
async def cancel_plan(
    plan_id: uuid.UUID,
    user_id: Annotated[uuid.UUID, Depends(require_user)],
) -> dict[str, Any]:
    async with AsyncSessionLocal() as session:
        plan = await _owned_plan(session, plan_id, user_id)
        if plan.status == "booked":
            raise HTTPException(status_code=409, detail="A booked plan cannot be cancelled here.")
        plan.status = "cancelled"
        await session.commit()
        await session.refresh(plan)
        resort = await session.get(Resort, plan.resort_id)
        payload = plan_payload(plan, resort.name if resort else None)
    return jsonable_encoder(payload)


@router.post("/api/plans/{plan_id}/fork", status_code=201, response_model=Plan)
async def fork_plan(
    plan_id: uuid.UUID,
    user_id: Annotated[uuid.UUID, Depends(require_user)],
) -> dict[str, Any]:
    """Copy a plan into a new draft; the original is left untouched.

    Prices are copied as stored, so they may be stale and are not re-checked here.
    """
    async with AsyncSessionLocal() as session:
        source = await _owned_plan(session, plan_id, user_id)
        fork = TripPlan(
            id=uuid.uuid4(),
            user_id=user_id,
            plan_number=await next_plan_number(session, user_id),
            forked_from_id=source.id,
            session_id=source.session_id,
            resort_id=source.resort_id,
            outbound_date=source.outbound_date,
            return_date=source.return_date,
            flight_option=source.flight_option,
            hotel_option=source.hotel_option,
            total_estimated_gbp=source.total_estimated_gbp,
            session_notes=source.session_notes,
            status="draft",
        )
        session.add(fork)
        await session.commit()
        await session.refresh(fork)
        resort = await session.get(Resort, fork.resort_id)
        payload = plan_payload(fork, resort.name if resort else None)
    return jsonable_encoder(payload)
