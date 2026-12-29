from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import desc, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.couple_extras import CoupleMilestone, DateIdea, ExpenseItem, PushSubscription
from app.models.user import User
from app.schemas.couple_extras import (
    DateIdeaCreate,
    DateIdeaOut,
    DateIdeaUpdate,
    ExpenseCreate,
    ExpenseOut,
    ExpenseUpdate,
    MilestoneCreate,
    MilestoneOut,
    PushSubscribeIn,
)
from app.services.auth import get_current_user
from app.services.push import get_or_create_vapid, send_push_to_user_detailed
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/api", tags=["couple-extras-and-push"])


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _can_access(vis: str, owner_id: int, user_id: int) -> bool:
    return vis == "shared" or owner_id == user_id


# ─── DATES & BUCKET LIST ──────────────────────────────────────────
@router.get("/dates", response_model=list[DateIdeaOut])
async def list_dates(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    stmt = (
        select(DateIdea)
        .where(or_(DateIdea.visibility == "shared", DateIdea.owner_id == user.id))
        .order_by(DateIdea.completed.asc(), desc(DateIdea.created_at))
    )
    return list((await db.execute(stmt)).scalars().all())


@router.post("/dates", response_model=DateIdeaOut)
async def create_date(
    payload: DateIdeaCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    item = DateIdea(owner_id=user.id, **payload.model_dump())
    db.add(item)
    await db.commit()
    await db.refresh(item)
    await ws_manager.broadcast({"type": "collections.changed", "payload": {"kind": "dates"}})
    return item


@router.patch("/dates/{item_id}", response_model=DateIdeaOut)
async def update_date(
    item_id: int,
    payload: DateIdeaUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    item = await db.get(DateIdea, item_id)
    if not item or not _can_access(item.visibility, item.owner_id, user.id):
        raise HTTPException(status_code=404, detail="Nie znaleziono pomysłu.")
    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(item, k, v)
    if "completed" in data:
        item.completed_at = _utcnow() if data["completed"] else None
    await db.commit()
    await db.refresh(item)
    await ws_manager.broadcast({"type": "collections.changed", "payload": {"kind": "dates"}})
    return item


@router.delete("/dates/{item_id}")
async def delete_date(
    item_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    item = await db.get(DateIdea, item_id)
    if not item or not _can_access(item.visibility, item.owner_id, user.id):
        raise HTTPException(status_code=404, detail="Nie znaleziono pomysłu.")
    await db.delete(item)
    await db.commit()
    await ws_manager.broadcast({"type": "collections.changed", "payload": {"kind": "dates"}})
    return {"ok": True}


# ─── BUDGET & EXPENSES ────────────────────────────────────────────
@router.get("/expenses", response_model=list[ExpenseOut])
async def list_expenses(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    stmt = (
        select(ExpenseItem)
        .where(or_(ExpenseItem.visibility == "shared", ExpenseItem.owner_id == user.id))
        .order_by(desc(ExpenseItem.expense_date), desc(ExpenseItem.created_at))
    )
    return list((await db.execute(stmt)).scalars().all())


@router.post("/expenses", response_model=ExpenseOut)
async def create_expense(
    payload: ExpenseCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    data = payload.model_dump()
    paid_by = data.pop("paid_by_id") or user.id
    item = ExpenseItem(owner_id=user.id, paid_by_id=paid_by, **data)
    db.add(item)
    await db.commit()
    await db.refresh(item)
    await ws_manager.broadcast({"type": "collections.changed", "payload": {"kind": "expenses"}})
    return item


@router.patch("/expenses/{item_id}", response_model=ExpenseOut)
async def update_expense(
    item_id: int,
    payload: ExpenseUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    item = await db.get(ExpenseItem, item_id)
    if not item or not _can_access(item.visibility, item.owner_id, user.id):
        raise HTTPException(status_code=404, detail="Nie znaleziono wydatku.")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(item, k, v)
    await db.commit()
    await db.refresh(item)
    await ws_manager.broadcast({"type": "collections.changed", "payload": {"kind": "expenses"}})
    return item


@router.post("/expenses/settle-all")
async def settle_all_expenses(
    list_id: int | None = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    stmt = select(ExpenseItem).where(
        ExpenseItem.visibility == "shared",
        ExpenseItem.settled.is_(False),
    )
    if list_id is not None:
        stmt = stmt.where(or_(ExpenseItem.list_id == list_id, ExpenseItem.list_id.is_(None)))
    items = (await db.execute(stmt)).scalars().all()
    for it in items:
        it.settled = True
    await db.commit()
    await ws_manager.broadcast({"type": "collections.changed", "payload": {"kind": "expenses"}})
    return {"settled": len(items)}


@router.delete("/expenses/{item_id}")
async def delete_expense(
    item_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    item = await db.get(ExpenseItem, item_id)
    if not item or not _can_access(item.visibility, item.owner_id, user.id):
        raise HTTPException(status_code=404, detail="Nie znaleziono wydatku.")
    await db.delete(item)
    await db.commit()
    await ws_manager.broadcast({"type": "collections.changed", "payload": {"kind": "expenses"}})
    return {"ok": True}


# ─── COUPLE MILESTONES ────────────────────────────────────────────
@router.get("/milestones", response_model=list[MilestoneOut])
async def list_milestones(
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    stmt = select(CoupleMilestone).order_by(CoupleMilestone.milestone_date.asc())
    return list((await db.execute(stmt)).scalars().all())


@router.post("/milestones", response_model=MilestoneOut)
async def create_milestone(
    payload: MilestoneCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    item = CoupleMilestone(owner_id=user.id, **payload.model_dump())
    db.add(item)
    await db.commit()
    await db.refresh(item)
    await ws_manager.broadcast({"type": "collections.changed", "payload": {"kind": "milestones"}})
    return item


@router.delete("/milestones/{item_id}")
async def delete_milestone(
    item_id: int,
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    item = await db.get(CoupleMilestone, item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Nie znaleziono daty.")
    await db.delete(item)
    await db.commit()
    await ws_manager.broadcast({"type": "collections.changed", "payload": {"kind": "milestones"}})
    return {"ok": True}


# ─── WEB PUSH (VAPID) ENDPOINTS ───────────────────────────────────
@router.get("/push/vapid-public-key")
async def get_vapid_public_key(
    db: AsyncSession = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    cfg = await get_or_create_vapid(db)
    return {"public_key": cfg.public_key}


@router.post("/push/subscribe")
async def subscribe_push(
    payload: PushSubscribeIn,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    existing = (
        await db.execute(select(PushSubscription).where(PushSubscription.endpoint == payload.endpoint))
    ).scalar_one_or_none()
    if existing:
        existing.user_id = user.id
        existing.p256dh = payload.p256dh
        existing.auth = payload.auth
        existing.user_agent = payload.user_agent
    else:
        db.add(
            PushSubscription(
                user_id=user.id,
                endpoint=payload.endpoint,
                p256dh=payload.p256dh,
                auth=payload.auth,
                user_agent=payload.user_agent,
            )
        )
    await db.commit()
    return {"ok": True}


@router.get("/push/status")
async def push_status(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    subs = (
        await db.execute(select(PushSubscription).where(PushSubscription.user_id == user.id))
    ).scalars().all()
    return {"subscribed_devices": len(subs)}


@router.post("/push/test")
async def test_push(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    sent, total, errors = await send_push_to_user_detailed(
        db,
        user.id,
        title="TwoDo 💕",
        body=f"Hej {user.display_name}! Powiadomienia Web Push działają idealnie!",
    )
    return {"sent": sent, "total": total, "errors": errors}
