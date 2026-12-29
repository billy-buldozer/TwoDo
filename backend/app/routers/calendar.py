from calendar import monthrange
from datetime import date, datetime, time, timedelta, timezone
from typing import Annotated
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.planner import CalendarEvent
from app.models.user import User
from app.schemas.planner import EventCreate, EventOut, EventUpdate, FreeSlotOut
from app.services.auth import get_current_user
from app.services.push import notify_partner_push
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/api/calendar", tags=["calendar"])

try:
    LOCAL_TZ = ZoneInfo("Europe/Warsaw")
except Exception:
    LOCAL_TZ = timezone(timedelta(hours=1))


async def _notify_calendar_change(visibility: str, owner_id: int, action: str, event_id: int) -> None:
    msg = {"type": "calendar.changed", "payload": {"action": action, "id": event_id}}
    if visibility == "shared":
        await ws_manager.broadcast(msg)
    else:
        await ws_manager.send_to_user(owner_id, msg)


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _add_months(d: date, months: int) -> date:
    total = (d.year * 12 + (d.month - 1)) + months
    year = total // 12
    month = total % 12 + 1
    day = min(d.day, monthrange(year, month)[1])
    return date(year, month, day)


def _expand_event(ev: CalendarEvent, win_start: date, win_end: date) -> list[EventOut]:
    """Expand a CalendarEvent (including recurring ones) into concrete occurrences within [win_start, win_end]."""
    ev_start_utc = _ensure_utc(ev.start_at)
    ev_end_utc = _ensure_utc(ev.end_at)
    ev_start_local = ev_start_utc.astimezone(LOCAL_TZ)
    ev_end_local = ev_end_utc.astimezone(LOCAL_TZ)
    duration = max(ev_end_utc - ev_start_utc, timedelta(minutes=15))

    until_date = win_end
    if ev.recurrence_until:
        try:
            parsed_until = date.fromisoformat(ev.recurrence_until)
            until_date = min(until_date, parsed_until)
        except ValueError:
            pass

    results: list[EventOut] = []

    def make_out(occ_start_local: datetime) -> EventOut:
        occ_start_utc = occ_start_local.astimezone(timezone.utc)
        if ev.all_day:
            occ_end_local = datetime.combine(occ_start_local.date(), time(23, 59, 59), tzinfo=LOCAL_TZ)
            occ_end_utc = occ_end_local.astimezone(timezone.utc)
        else:
            occ_end_utc = occ_start_utc + duration
        return EventOut(
            id=ev.id,
            owner_id=ev.owner_id,
            visibility=ev.visibility,
            title=ev.title,
            description=ev.description,
            location=ev.location,
            category=ev.category,
            color=ev.color,
            start_at=occ_start_utc,
            end_at=occ_end_utc,
            all_day=ev.all_day,
            recurrence=ev.recurrence,
            recurrence_until=ev.recurrence_until,
            reminder_minutes=ev.reminder_minutes,
            version=ev.version,
            occurrence_date=occ_start_local.date().isoformat(),
        )

    if ev.recurrence == "none":
        if ev_end_local.date() >= win_start and ev_start_local.date() <= win_end:
            results.append(make_out(ev_start_local))
        return results

    base_date = ev_start_local.date()
    base_time = ev_start_local.time()
    cur_date = base_date
    step = 0
    max_steps = 400
    while cur_date <= until_date and step < max_steps:
        if cur_date >= win_start:
            occ_start_local = datetime.combine(cur_date, base_time, tzinfo=LOCAL_TZ)
            results.append(make_out(occ_start_local))
        step += 1
        if ev.recurrence == "daily":
            cur_date = base_date + timedelta(days=step)
        elif ev.recurrence == "weekly":
            cur_date = base_date + timedelta(weeks=step)
        elif ev.recurrence == "biweekly":
            cur_date = base_date + timedelta(weeks=2 * step)
        elif ev.recurrence == "monthly":
            cur_date = _add_months(base_date, step)
        elif ev.recurrence == "yearly":
            cur_date = _add_months(base_date, 12 * step)
        else:
            break

    return results


@router.get("/events", response_model=list[EventOut])
async def list_events(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    start: str | None = Query(default=None, description="YYYY-MM-DD"),
    end: str | None = Query(default=None, description="YYYY-MM-DD"),
    visibility: str | None = Query(default=None),
) -> list[EventOut]:
    today = date.today()
    win_start = date.fromisoformat(start) if start else today.replace(day=1)
    win_end = date.fromisoformat(end) if end else (win_start + timedelta(days=45))

    stmt = select(CalendarEvent).where(
        or_(CalendarEvent.visibility == "shared", CalendarEvent.owner_id == current_user.id)
    )
    if visibility in ("private", "shared"):
        stmt = stmt.where(CalendarEvent.visibility == visibility)

    raw_events = (await db.execute(stmt)).scalars().all()
    expanded: list[EventOut] = []
    for ev in raw_events:
        expanded.extend(_expand_event(ev, win_start, win_end))

    expanded.sort(key=lambda e: e.start_at)
    return expanded


@router.get("/free-slots", response_model=list[FreeSlotOut])
async def get_couple_free_slots(
    _current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    target_date: str = Query(alias="date", description="YYYY-MM-DD"),
    day_start_hour: int = Query(default=8, ge=0, le=22),
    day_end_hour: int = Query(default=22, ge=1, le=24),
    tz_offset_minutes: int = Query(default=60, ge=-720, le=840),
) -> list[FreeSlotOut]:
    """
    Compute overlapping free time slots for BOTH users on target_date in user's local timezone.
    Private events are included ONLY as anonymous busy intervals — their titles/details are never exposed.
    """
    day = date.fromisoformat(target_date)
    all_events = (await db.execute(select(CalendarEvent))).scalars().all()

    offset = timedelta(minutes=tz_offset_minutes)
    window_start_min = day_start_hour * 60
    window_end_min = day_end_hour * 60
    busy: list[tuple[int, int]] = []

    for ev in all_events:
        for occ in _expand_event(ev, day - timedelta(days=1), day + timedelta(days=1)):
            local_start = occ.start_at + offset
            local_end = occ.end_at + offset
            if local_end.date() < day or local_start.date() > day:
                continue
            if occ.all_day:
                if occ.category in ("event", "pwr"):
                    busy.append((window_start_min, window_end_min))
                continue
            s_min = 0 if local_start.date() < day else local_start.hour * 60 + local_start.minute
            e_min = window_end_min if local_end.date() > day else local_end.hour * 60 + local_end.minute
            clamped_s = max(window_start_min, s_min)
            clamped_e = min(window_end_min, e_min)
            if clamped_e > clamped_s:
                busy.append((clamped_s, clamped_e))

    busy.sort()
    merged: list[tuple[int, int]] = []
    for s, e in busy:
        if not merged or s > merged[-1][1]:
            merged.append((s, e))
        else:
            merged[-1] = (merged[-1][0], max(merged[-1][1], e))

    slots: list[FreeSlotOut] = []
    cursor = window_start_min
    for s, e in merged:
        if s - cursor >= 30:
            slots.append(
                FreeSlotOut(
                    start_time=f"{cursor // 60:02d}:{cursor % 60:02d}",
                    end_time=f"{s // 60:02d}:{s % 60:02d}",
                    duration_minutes=s - cursor,
                )
            )
        cursor = max(cursor, e)

    if window_end_min - cursor >= 30:
        slots.append(
            FreeSlotOut(
                start_time=f"{cursor // 60:02d}:{cursor % 60:02d}",
                end_time=f"{window_end_min // 60:02d}:{window_end_min % 60:02d}",
                duration_minutes=window_end_min - cursor,
            )
        )

    return slots


@router.post("/events", response_model=EventOut, status_code=status.HTTP_201_CREATED)
async def create_event(
    payload: EventCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> EventOut:
    start_at = _ensure_utc(payload.start_at)
    end_at = _ensure_utc(payload.end_at)
    if end_at < start_at:
        end_at = start_at + timedelta(hours=1)

    ev = CalendarEvent(
        owner_id=current_user.id,
        visibility=payload.visibility,
        title=payload.title.strip(),
        description=payload.description.strip() if payload.description else None,
        location=payload.location.strip() if payload.location else None,
        category=payload.category,
        color=payload.color,
        start_at=start_at,
        end_at=end_at,
        all_day=payload.all_day,
        recurrence=payload.recurrence,
        recurrence_until=payload.recurrence_until,
        reminder_minutes=payload.reminder_minutes,
    )
    db.add(ev)
    await db.commit()
    await db.refresh(ev)
    await _notify_calendar_change(ev.visibility, current_user.id, "created", ev.id)
    local_start = _ensure_utc(ev.start_at).astimezone(LOCAL_TZ)
    if ev.visibility == "shared":
        when_label = (
            f"{local_start.strftime('%d.%m')} (cały dzień)"
            if ev.all_day
            else local_start.strftime("%d.%m o %H:%M")
        )
        await notify_partner_push(
            db,
            current_user,
            title="TwoDo 📅 Nowe wspólne wydarzenie",
            body=f"{current_user.display_name} dodał(a): {ev.title} • {when_label}",
        )
    out = EventOut.model_validate(ev)
    out.occurrence_date = local_start.date().isoformat()
    return out


@router.patch("/events/{event_id}", response_model=EventOut)
async def update_event(
    event_id: int,
    payload: EventUpdate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> EventOut:
    ev = (await db.execute(select(CalendarEvent).where(CalendarEvent.id == event_id))).scalar_one_or_none()
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Nie znaleziono wydarzenia.")
    if ev.visibility == "private" and ev.owner_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Brak dostępu.")

    prev_vis = ev.visibility
    data = payload.model_dump(exclude_unset=True)
    for field in ("title", "description", "location", "visibility", "category", "color", "all_day", "recurrence", "recurrence_until", "reminder_minutes"):
        if field in data:
            val = data[field]
            if isinstance(val, str):
                val = val.strip()
            setattr(ev, field, val)
    if "start_at" in data and data["start_at"] is not None:
        ev.start_at = _ensure_utc(data["start_at"])
    if "end_at" in data and data["end_at"] is not None:
        ev.end_at = _ensure_utc(data["end_at"])

    ev.version += 1
    await db.commit()
    await db.refresh(ev)

    notify_vis = "shared" if ("shared" in (prev_vis, ev.visibility)) else "private"
    await _notify_calendar_change(notify_vis, ev.owner_id, "updated", ev.id)
    out = EventOut.model_validate(ev)
    out.occurrence_date = _ensure_utc(ev.start_at).astimezone(LOCAL_TZ).date().isoformat()
    return out


@router.delete("/events/{event_id}")
async def delete_event(
    event_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict[str, bool]:
    ev = (await db.execute(select(CalendarEvent).where(CalendarEvent.id == event_id))).scalar_one_or_none()
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Nie znaleziono wydarzenia.")
    if ev.visibility == "private" and ev.owner_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Brak dostępu.")

    vis = ev.visibility
    owner_id = ev.owner_id
    await db.delete(ev)
    await db.commit()
    await _notify_calendar_change(vis, owner_id, "deleted", event_id)
    return {"ok": True}
