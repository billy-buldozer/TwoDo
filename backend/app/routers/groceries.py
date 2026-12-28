from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import asc, delete, desc, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.planner import GroceryItem
from app.models.user import User
from app.schemas.planner import GroceryCreate, GroceryOut, GroceryUpdate
from app.services.auth import get_current_user
from app.services.push import send_push_to_user
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/api/groceries", tags=["groceries"])


async def _notify_grocery_change(visibility: str, owner_id: int, action: str, item_id: int | None = None) -> None:
    msg = {"type": "groceries.changed", "payload": {"action": action, "id": item_id}}
    if visibility == "shared":
        await ws_manager.broadcast(msg)
    else:
        await ws_manager.send_to_user(owner_id, msg)


@router.get("", response_model=list[GroceryOut])
async def list_groceries(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    visibility: str | None = Query(default=None),
) -> list[GroceryOut]:
    stmt = select(GroceryItem).where(
        or_(GroceryItem.visibility == "shared", GroceryItem.owner_id == current_user.id)
    )
    if visibility in ("private", "shared"):
        stmt = stmt.where(GroceryItem.visibility == visibility)

    stmt = stmt.order_by(asc(GroceryItem.checked), asc(GroceryItem.category), desc(GroceryItem.created_at))
    items = (await db.execute(stmt)).scalars().all()
    return [GroceryOut.model_validate(i) for i in items]


@router.post("", response_model=GroceryOut, status_code=status.HTTP_201_CREATED)
async def create_grocery(
    payload: GroceryCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> GroceryOut:
    item = GroceryItem(
        owner_id=current_user.id,
        list_id=payload.list_id,
        visibility=payload.visibility,
        name=payload.name.strip(),
        quantity=payload.quantity,
        unit=payload.unit.strip() or "szt.",
        category=payload.category.strip() or "Inne",
        notes=payload.notes.strip() if payload.notes else None,
    )
    db.add(item)
    await db.commit()
    await db.refresh(item)
    await _notify_grocery_change(item.visibility, current_user.id, "created", item.id)
    if item.visibility == "shared":
        partner = (await db.execute(select(User).where(User.id != current_user.id).limit(1))).scalar_one_or_none()
        if partner:
            await send_push_to_user(
                db,
                partner.id,
                title="TwoDo 🛒 Lista zakupów",
                body=f"{current_user.display_name} dodał(a): {item.name} ({item.quantity:g} {item.unit})",
            )
    return GroceryOut.model_validate(item)


@router.patch("/{item_id}", response_model=GroceryOut)
async def update_grocery(
    item_id: int,
    payload: GroceryUpdate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> GroceryOut:
    item = (await db.execute(select(GroceryItem).where(GroceryItem.id == item_id))).scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Nie znaleziono produktu.")
    if item.visibility == "private" and item.owner_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Brak dostępu.")

    prev_vis = item.visibility
    data = payload.model_dump(exclude_unset=True)

    if "name" in data and data["name"]:
        item.name = data["name"].strip()
    if "quantity" in data and data["quantity"] is not None:
        item.quantity = data["quantity"]
    if "unit" in data and data["unit"]:
        item.unit = data["unit"].strip()
    if "category" in data and data["category"]:
        item.category = data["category"].strip()
    if "visibility" in data and data["visibility"]:
        item.visibility = data["visibility"]
    if "notes" in data:
        item.notes = data["notes"].strip() if data["notes"] else None
    if "checked" in data and data["checked"] is not None:
        item.checked = data["checked"]
        item.checked_by_id = current_user.id if item.checked else None

    item.version += 1
    await db.commit()
    await db.refresh(item)

    notify_vis = "shared" if ("shared" in (prev_vis, item.visibility)) else "private"
    await _notify_grocery_change(notify_vis, item.owner_id, "updated", item.id)
    return GroceryOut.model_validate(item)


@router.delete("/{item_id}")
async def delete_grocery(
    item_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict[str, bool]:
    item = (await db.execute(select(GroceryItem).where(GroceryItem.id == item_id))).scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Nie znaleziono produktu.")
    if item.visibility == "private" and item.owner_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Brak dostępu.")

    vis = item.visibility
    owner_id = item.owner_id
    await db.delete(item)
    await db.commit()
    await _notify_grocery_change(vis, owner_id, "deleted", item_id)
    return {"ok": True}


@router.post("/clear-checked")
async def clear_checked_groceries(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict[str, int]:
    stmt = delete(GroceryItem).where(
        GroceryItem.checked.is_(True),
        or_(GroceryItem.visibility == "shared", GroceryItem.owner_id == current_user.id),
    )
    res = await db.execute(stmt)
    await db.commit()
    await ws_manager.broadcast({"type": "groceries.changed", "payload": {"action": "cleared"}})
    return {"deleted": res.rowcount or 0}
