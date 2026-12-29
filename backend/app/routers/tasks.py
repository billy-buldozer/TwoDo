from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import asc, desc, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.planner import TaskItem
from app.models.user import User
from app.schemas.planner import TaskCreate, TaskOut, TaskUpdate
from app.services.auth import get_current_user
from app.services.push import notify_partner_push
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/api/tasks", tags=["tasks"])


async def _notify_task_change(visibility: str, owner_id: int, action: str, task_id: int) -> None:
    msg = {"type": "tasks.changed", "payload": {"action": action, "id": task_id}}
    if visibility == "shared":
        await ws_manager.broadcast(msg)
    else:
        await ws_manager.send_to_user(owner_id, msg)


@router.get("", response_model=list[TaskOut])
async def list_tasks(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    visibility: str | None = Query(default=None),
    due_date: str | None = Query(default=None),
    list_name: str | None = Query(default=None),
) -> list[TaskOut]:
    stmt = select(TaskItem).where(
        or_(TaskItem.visibility == "shared", TaskItem.owner_id == current_user.id)
    )
    if visibility in ("private", "shared"):
        stmt = stmt.where(TaskItem.visibility == visibility)
    if due_date:
        stmt = stmt.where(TaskItem.due_date == due_date)
    if list_name:
        stmt = stmt.where(TaskItem.list_name == list_name)

    stmt = stmt.order_by(asc(TaskItem.completed), asc(TaskItem.position), desc(TaskItem.created_at))
    items = (await db.execute(stmt)).scalars().all()
    return [TaskOut.model_validate(i) for i in items]


@router.post("", response_model=TaskOut, status_code=status.HTTP_201_CREATED)
async def create_task(
    payload: TaskCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> TaskOut:
    item = TaskItem(
        owner_id=current_user.id,
        assigned_to_id=payload.assigned_to_id,
        title=payload.title.strip(),
        notes=payload.notes.strip() if payload.notes else None,
        list_name=payload.list_name.strip() or "Codzienne",
        visibility=payload.visibility,
        due_date=payload.due_date,
        priority=payload.priority,
        color=payload.color,
        subtasks=[s.model_dump() for s in payload.subtasks],
    )
    db.add(item)
    await db.commit()
    await db.refresh(item)
    await _notify_task_change(item.visibility, current_user.id, "created", item.id)
    if item.visibility == "shared":
        await notify_partner_push(
            db,
            current_user,
            title="TwoDo ✅ Nowe wspólne zadanie",
            body=f"{current_user.display_name} dodał(a): {item.title}",
        )
    return TaskOut.model_validate(item)


@router.patch("/{task_id}", response_model=TaskOut)
async def update_task(
    task_id: int,
    payload: TaskUpdate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> TaskOut:
    item = (await db.execute(select(TaskItem).where(TaskItem.id == task_id))).scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Nie znaleziono zadania.")
    if item.visibility == "private" and item.owner_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Brak dostępu do prywatnego zadania.")

    prev_visibility = item.visibility
    was_completed = item.completed
    data = payload.model_dump(exclude_unset=True)

    if "title" in data and data["title"] is not None:
        item.title = data["title"].strip()
    if "notes" in data:
        item.notes = data["notes"].strip() if data["notes"] else None
    if "list_name" in data and data["list_name"]:
        item.list_name = data["list_name"].strip()
    if "visibility" in data and data["visibility"]:
        item.visibility = data["visibility"]
    if "due_date" in data:
        item.due_date = data["due_date"]
    if "priority" in data and data["priority"]:
        item.priority = data["priority"]
    if "color" in data and data["color"]:
        item.color = data["color"]
    if "assigned_to_id" in data:
        item.assigned_to_id = data["assigned_to_id"]
    if "subtasks" in data and data["subtasks"] is not None:
        item.subtasks = [s.model_dump() if hasattr(s, "model_dump") else s for s in data["subtasks"]]
    if "position" in data and data["position"] is not None:
        item.position = data["position"]
    if "completed" in data and data["completed"] is not None:
        item.completed = data["completed"]
        item.completed_at = datetime.now(timezone.utc) if item.completed else None

    item.version += 1
    await db.commit()
    await db.refresh(item)

    notify_vis = "shared" if ("shared" in (prev_visibility, item.visibility)) else "private"
    await _notify_task_change(notify_vis, item.owner_id, "updated", item.id)
    if not was_completed and item.completed and item.visibility == "shared":
        await notify_partner_push(
            db,
            current_user,
            title="TwoDo 🎉 Zadanie ukończone",
            body=f"{current_user.display_name} odhaczył(a): {item.title}",
        )
    return TaskOut.model_validate(item)


@router.delete("/{task_id}")
async def delete_task(
    task_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict[str, bool]:
    item = (await db.execute(select(TaskItem).where(TaskItem.id == task_id))).scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Nie znaleziono zadania.")
    if item.visibility == "private" and item.owner_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Brak dostępu.")

    vis = item.visibility
    owner_id = item.owner_id
    await db.delete(item)
    await db.commit()
    await _notify_task_change(vis, owner_id, "deleted", task_id)
    return {"ok": True}
