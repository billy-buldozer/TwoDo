from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import asc, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.lists import UserList, UserPreferences
from app.models.user import User
from app.schemas.lists import (
    UserListCreate,
    UserListOut,
    UserListReorder,
    UserListUpdate,
    UserPreferencesOut,
    UserPreferencesUpdate,
)
from app.services.auth import get_current_user
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/api", tags=["lists-and-preferences"])


def _can_access(vis: str, owner_id: int, user_id: int) -> bool:
    return vis == "shared" or owner_id == user_id


# ─── USER LISTS ───────────────────────────────────────────────────
@router.get("/lists", response_model=list[UserListOut])
async def get_user_lists(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    stmt = (
        select(UserList)
        .where(or_(UserList.visibility == "shared", UserList.owner_id == user.id))
        .order_by(asc(UserList.position), asc(UserList.created_at))
    )
    return list((await db.execute(stmt)).scalars().all())


@router.post("/lists", response_model=UserListOut)
async def create_user_list(
    payload: UserListCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    # Journal is strictly private by design
    visibility = "private" if payload.kind == "journal" else payload.visibility

    existing = (await db.execute(select(UserList))).scalars().all()
    next_pos = max((x.position for x in existing), default=-1) + 1

    item = UserList(
        owner_id=user.id,
        visibility=visibility,
        kind=payload.kind,
        name=payload.name.strip(),
        icon=payload.icon,
        color=payload.color,
        settings=payload.settings,
        position=next_pos,
    )
    db.add(item)
    await db.commit()
    await db.refresh(item)
    await ws_manager.broadcast({"type": "lists.changed", "payload": {"id": item.id}})
    return item


@router.patch("/lists/{list_id}", response_model=UserListOut)
async def update_user_list(
    list_id: int,
    payload: UserListUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    item = await db.get(UserList, list_id)
    if not item or not _can_access(item.visibility, item.owner_id, user.id):
        raise HTTPException(status_code=404, detail="Nie znaleziono listy.")
    data = payload.model_dump(exclude_unset=True)
    if "name" in data and data["name"]:
        data["name"] = data["name"].strip()
    if item.kind == "journal" and "visibility" in data:
        data["visibility"] = "private"
    for k, v in data.items():
        setattr(item, k, v)
    await db.commit()
    await db.refresh(item)
    await ws_manager.broadcast({"type": "lists.changed", "payload": {"id": item.id}})
    return item


@router.post("/lists/reorder")
async def reorder_user_lists(
    payload: UserListReorder,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    for pos, lid in enumerate(payload.ordered_ids):
        item = await db.get(UserList, lid)
        if item and _can_access(item.visibility, item.owner_id, user.id):
            item.position = pos
    await db.commit()
    await ws_manager.broadcast({"type": "lists.changed", "payload": {"reordered": True}})
    return {"ok": True}


@router.delete("/lists/{list_id}")
async def delete_user_list(
    list_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    item = await db.get(UserList, list_id)
    if not item or not _can_access(item.visibility, item.owner_id, user.id):
        raise HTTPException(status_code=404, detail="Nie znaleziono listy.")
    await db.delete(item)
    await db.commit()
    await ws_manager.broadcast({"type": "lists.changed", "payload": {"deleted": list_id}})
    return {"ok": True}


# ─── USER PREFERENCES (SETTINGS & THEMES) ─────────────────────────
async def _get_or_create_prefs(db: AsyncSession, user_id: int) -> UserPreferences:
    prefs = await db.get(UserPreferences, user_id)
    if not prefs:
        prefs = UserPreferences(user_id=user_id)
        db.add(prefs)
        await db.commit()
        await db.refresh(prefs)
    return prefs


@router.get("/preferences", response_model=UserPreferencesOut)
async def get_preferences(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return await _get_or_create_prefs(db, user.id)


@router.patch("/preferences", response_model=UserPreferencesOut)
async def update_preferences(
    payload: UserPreferencesUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    prefs = await _get_or_create_prefs(db, user.id)
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(prefs, k, v)
    await db.commit()
    await db.refresh(prefs)
    return prefs
