from datetime import date, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import asc, desc, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.habits import Habit, HabitLog, Resolution
from app.models.user import User
from app.schemas.habits import (
    DailyStatPoint,
    HabitCreate,
    HabitLogIn,
    HabitOut,
    HabitStatsOut,
    HabitUpdate,
    ResolutionCreate,
    ResolutionOut,
    ResolutionUpdate,
)
from app.services.auth import get_current_user
from app.services.ws_manager import ws_manager

router = APIRouter(tags=["habits"])


async def _notify_habits(visibility: str, owner_id: int, action: str) -> None:
    msg = {"type": "habits.changed", "payload": {"action": action}}
    if visibility == "shared":
        await ws_manager.broadcast(msg)
    else:
        await ws_manager.send_to_user(owner_id, msg)


def _compute_streak(completed_dates: set[str], ref_day: date) -> int:
    """Count consecutive completed days ending today (or yesterday if today not yet done)."""
    cursor = ref_day
    if cursor.isoformat() not in completed_dates:
        cursor = ref_day - timedelta(days=1)
    streak = 0
    while cursor.isoformat() in completed_dates:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


def _build_habit_out(
    habit: Habit,
    logs: list[HabitLog],
    current_user_id: int,
    partner_id: int | None,
    ref_day: date,
) -> HabitOut:
    week_isos = {(ref_day - timedelta(days=i)).isoformat() for i in range(7)}

    my_week: dict[str, int] = {}
    partner_week: dict[str, int] = {}
    my_done_dates: set[str] = set()
    partner_done_dates: set[str] = set()

    for log in logs:
        if log.user_id == current_user_id:
            if log.log_date in week_isos:
                my_week[log.log_date] = log.value
            if log.value >= habit.target_value:
                my_done_dates.add(log.log_date)
        elif partner_id is not None and log.user_id == partner_id and habit.visibility == "shared":
            if log.log_date in week_isos:
                partner_week[log.log_date] = log.value
            if log.value >= habit.target_value:
                partner_done_dates.add(log.log_date)

    return HabitOut(
        id=habit.id,
        owner_id=habit.owner_id,
        list_id=habit.list_id,
        visibility=habit.visibility,
        title=habit.title,
        icon=habit.icon,
        color=habit.color,
        kind=habit.kind,
        target_value=habit.target_value,
        unit=habit.unit,
        frequency_days=habit.frequency_days,
        challenge_days=habit.challenge_days,
        archived=habit.archived,
        my_week=my_week,
        partner_week=partner_week,
        my_streak=_compute_streak(my_done_dates, ref_day),
        partner_streak=_compute_streak(partner_done_dates, ref_day) if habit.visibility == "shared" else 0,
        my_total_days=len(my_done_dates),
        partner_total_days=len(partner_done_dates) if habit.visibility == "shared" else 0,
    )


@router.get("/api/habits", response_model=list[HabitOut])
async def list_habits(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    today: str | None = Query(default=None, description="YYYY-MM-DD client local date"),
) -> list[HabitOut]:
    ref_day = date.fromisoformat(today) if today else date.today()
    partner = (await db.execute(select(User).where(User.id != current_user.id).limit(1))).scalar_one_or_none()
    partner_id = partner.id if partner else None

    habits = (
        await db.execute(
            select(Habit)
            .where(
                Habit.archived.is_(False),
                or_(Habit.visibility == "shared", Habit.owner_id == current_user.id),
            )
            .order_by(desc(Habit.visibility == "shared"), asc(Habit.created_at))
        )
    ).scalars().all()

    if not habits:
        return []

    habit_ids = [h.id for h in habits]
    logs = (
        await db.execute(select(HabitLog).where(HabitLog.habit_id.in_(habit_ids)))
    ).scalars().all()

    logs_by_habit: dict[int, list[HabitLog]] = {hid: [] for hid in habit_ids}
    for log in logs:
        logs_by_habit[log.habit_id].append(log)

    return [_build_habit_out(h, logs_by_habit[h.id], current_user.id, partner_id, ref_day) for h in habits]


@router.get("/api/habits/stats", response_model=HabitStatsOut)
async def get_habit_stats(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    today: str | None = Query(default=None),
) -> HabitStatsOut:
    ref_day = date.fromisoformat(today) if today else date.today()
    habits = (
        await db.execute(
            select(Habit).where(
                Habit.archived.is_(False),
                or_(Habit.visibility == "shared", Habit.owner_id == current_user.id),
            )
        )
    ).scalars().all()

    total_habits = len(habits)
    habit_targets = {h.id: h.target_value for h in habits}
    shared_challenges = sum(1 for h in habits if h.visibility == "shared")

    logs = (
        await db.execute(
            select(HabitLog).where(
                HabitLog.user_id == current_user.id,
                HabitLog.habit_id.in_(list(habit_targets.keys()) or [-1]),
            )
        )
    ).scalars().all()

    done_by_date: dict[str, int] = {}
    dates_by_habit: dict[int, set[str]] = {hid: set() for hid in habit_targets}
    total_checkins = 0

    for log in logs:
        target = habit_targets.get(log.habit_id, 1)
        if log.value >= target:
            done_by_date[log.log_date] = done_by_date.get(log.log_date, 0) + 1
            dates_by_habit[log.habit_id].add(log.log_date)
            total_checkins += 1

    days: list[DailyStatPoint] = []
    for offset in range(13, -1, -1):
        d_iso = (ref_day - timedelta(days=offset)).isoformat()
        comp = done_by_date.get(d_iso, 0)
        pct = round((comp / total_habits) * 100) if total_habits else 0
        days.append(DailyStatPoint(date=d_iso, completed=comp, total=total_habits, pct=pct))

    last7 = days[-7:]
    weekly_pct = round(sum(p.pct for p in last7) / len(last7)) if last7 else 0
    best_streak = max((_compute_streak(ds, ref_day) for ds in dates_by_habit.values()), default=0)

    return HabitStatsOut(
        days=days,
        weekly_pct=weekly_pct,
        best_streak=best_streak,
        total_checkins=total_checkins,
        shared_challenges_count=shared_challenges,
    )


@router.post("/api/habits", response_model=HabitOut, status_code=status.HTTP_201_CREATED)
async def create_habit(
    payload: HabitCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> HabitOut:
    habit = Habit(
        owner_id=current_user.id,
        list_id=payload.list_id,
        visibility=payload.visibility,
        title=payload.title.strip(),
        icon=payload.icon.strip() or "✨",
        color=payload.color,
        kind=payload.kind,
        target_value=1 if payload.kind == "boolean" else payload.target_value,
        unit=payload.unit.strip() if payload.unit else None,
        frequency_days=payload.frequency_days,
        challenge_days=payload.challenge_days,
    )
    db.add(habit)
    await db.commit()
    await db.refresh(habit)
    await _notify_habits(habit.visibility, current_user.id, "created")
    return _build_habit_out(habit, [], current_user.id, None, date.today())


@router.patch("/api/habits/{habit_id}", response_model=HabitOut)
async def update_habit(
    habit_id: int,
    payload: HabitUpdate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> HabitOut:
    habit = (await db.execute(select(Habit).where(Habit.id == habit_id))).scalar_one_or_none()
    if not habit:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Nie znaleziono nawyku.")
    if habit.visibility == "private" and habit.owner_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Brak dostępu.")

    prev_vis = habit.visibility
    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        if isinstance(v, str):
            v = v.strip()
        setattr(habit, k, v)
    await db.commit()
    await db.refresh(habit)

    notify_vis = "shared" if ("shared" in (prev_vis, habit.visibility)) else "private"
    await _notify_habits(notify_vis, habit.owner_id, "updated")

    logs = (await db.execute(select(HabitLog).where(HabitLog.habit_id == habit.id))).scalars().all()
    partner = (await db.execute(select(User).where(User.id != current_user.id).limit(1))).scalar_one_or_none()
    return _build_habit_out(habit, logs, current_user.id, partner.id if partner else None, date.today())


@router.delete("/api/habits/{habit_id}")
async def delete_habit(
    habit_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict[str, bool]:
    habit = (await db.execute(select(Habit).where(Habit.id == habit_id))).scalar_one_or_none()
    if not habit:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Nie znaleziono nawyku.")
    if habit.visibility == "private" and habit.owner_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Brak dostępu.")

    vis = habit.visibility
    owner_id = habit.owner_id
    await db.delete(habit)
    await db.commit()
    await _notify_habits(vis, owner_id, "deleted")
    return {"ok": True}


@router.post("/api/habits/{habit_id}/log", response_model=HabitOut)
async def log_habit(
    habit_id: int,
    payload: HabitLogIn,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> HabitOut:
    habit = (await db.execute(select(Habit).where(Habit.id == habit_id))).scalar_one_or_none()
    if not habit:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Nie znaleziono nawyku.")
    if habit.visibility == "private" and habit.owner_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Brak dostępu.")

    existing = (
        await db.execute(
            select(HabitLog).where(
                HabitLog.habit_id == habit.id,
                HabitLog.user_id == current_user.id,
                HabitLog.log_date == payload.log_date,
            )
        )
    ).scalar_one_or_none()

    if payload.value is not None:
        next_val = max(0, payload.value)
    elif payload.delta is not None:
        cur = existing.value if existing else 0
        next_val = max(0, cur + payload.delta)
    else:
        # Toggle boolean habit
        cur = existing.value if existing else 0
        next_val = 0 if cur >= habit.target_value else habit.target_value

    if next_val == 0:
        if existing:
            await db.delete(existing)
    else:
        if existing:
            existing.value = next_val
        else:
            db.add(
                HabitLog(
                    habit_id=habit.id,
                    user_id=current_user.id,
                    log_date=payload.log_date,
                    value=next_val,
                )
            )

    await db.commit()
    await _notify_habits(habit.visibility, current_user.id, "logged")

    logs = (await db.execute(select(HabitLog).where(HabitLog.habit_id == habit.id))).scalars().all()
    partner = (await db.execute(select(User).where(User.id != current_user.id).limit(1))).scalar_one_or_none()
    ref_day = date.fromisoformat(payload.log_date)
    return _build_habit_out(habit, logs, current_user.id, partner.id if partner else None, max(ref_day, date.today()))


# --- RESOLUTIONS ---


@router.get("/api/resolutions", response_model=list[ResolutionOut])
async def list_resolutions(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[ResolutionOut]:
    rows = (
        await db.execute(
            select(Resolution)
            .where(or_(Resolution.visibility == "shared", Resolution.owner_id == current_user.id))
            .order_by(asc(Resolution.completed), desc(Resolution.year), desc(Resolution.created_at))
        )
    ).scalars().all()
    return [ResolutionOut.model_validate(r) for r in rows]


@router.post("/api/resolutions", response_model=ResolutionOut, status_code=status.HTTP_201_CREATED)
async def create_resolution(
    payload: ResolutionCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ResolutionOut:
    milestones = [m.model_dump() for m in payload.milestones]
    progress = payload.progress
    if payload.target_value and payload.target_value > 0:
        progress = min(100, round((payload.current_value / payload.target_value) * 100))
    elif milestones:
        done = sum(1 for m in milestones if m["done"])
        progress = round((done / len(milestones)) * 100)

    row = Resolution(
        owner_id=current_user.id,
        list_id=payload.list_id,
        visibility=payload.visibility,
        title=payload.title.strip(),
        description=payload.description.strip() if payload.description else None,
        year=payload.year,
        category=payload.category.strip() or "Rozwój",
        color=payload.color,
        progress=progress,
        target_value=payload.target_value,
        current_value=payload.current_value,
        step_value=payload.step_value,
        unit=payload.unit.strip() if payload.unit else None,
        milestones=milestones,
        completed=progress >= 100,
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    await _notify_habits(row.visibility, current_user.id, "resolution_created")
    return ResolutionOut.model_validate(row)


@router.patch("/api/resolutions/{res_id}", response_model=ResolutionOut)
async def update_resolution(
    res_id: int,
    payload: ResolutionUpdate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ResolutionOut:
    row = (await db.execute(select(Resolution).where(Resolution.id == res_id))).scalar_one_or_none()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Nie znaleziono postanowienia.")
    if row.visibility == "private" and row.owner_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Brak dostępu.")

    prev_vis = row.visibility
    data = payload.model_dump(exclude_unset=True)
    if "milestones" in data and data["milestones"] is not None:
        ms = [m.model_dump() if hasattr(m, "model_dump") else m for m in data["milestones"]]
        row.milestones = ms
        if ms:
            done = sum(1 for m in ms if m.get("done"))
            row.progress = round((done / len(ms)) * 100)
            row.completed = row.progress >= 100
        data.pop("milestones")

    for k, v in data.items():
        if isinstance(v, str):
            v = v.strip()
        setattr(row, k, v)

    if ("current_value" in data or "target_value" in data) and row.target_value and row.target_value > 0:
        row.progress = min(100, round((row.current_value / row.target_value) * 100))
        row.completed = row.progress >= 100
    elif "progress" in data and data["progress"] is not None:
        row.completed = row.progress >= 100
    elif "completed" in data and data["completed"] is True and row.progress < 100:
        row.progress = 100

    await db.commit()
    await db.refresh(row)
    notify_vis = "shared" if ("shared" in (prev_vis, row.visibility)) else "private"
    await _notify_habits(notify_vis, row.owner_id, "resolution_updated")
    return ResolutionOut.model_validate(row)


@router.delete("/api/resolutions/{res_id}")
async def delete_resolution(
    res_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict[str, bool]:
    row = (await db.execute(select(Resolution).where(Resolution.id == res_id))).scalar_one_or_none()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Nie znaleziono postanowienia.")
    if row.visibility == "private" and row.owner_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Brak dostępu.")

    vis = row.visibility
    owner_id = row.owner_id
    await db.delete(row)
    await db.commit()
    await _notify_habits(vis, owner_id, "resolution_deleted")
    return {"ok": True}
