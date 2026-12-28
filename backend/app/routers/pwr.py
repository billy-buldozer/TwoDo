import ipaddress
import socket
from datetime import date, datetime, timedelta, timezone
from typing import Annotated
from urllib.parse import urlparse
from zoneinfo import ZoneInfo

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import asc, delete, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.habits import PwrAcademicCalendar, PwrItem
from app.models.lists import UserPreferences
from app.models.planner import CalendarEvent
from app.models.user import CoupleSettings, User
from app.schemas.habits import (
    IcsImportRequest,
    IcsImportResult,
    IcsUrlImportRequest,
    PwrAcademicCalendarOut,
    PwrAcademicSyncIn,
    PwrItemCreate,
    PwrItemOut,
    PwrItemUpdate,
)
from app.services.auth import get_current_user
from app.services.pwr_calendar import PWR_ACADEMIC_CALENDAR_URL, fetch_pwr_academic_calendar
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/api/pwr", tags=["pwr"])

try:
    WARSAW_TZ = ZoneInfo("Europe/Warsaw")
except Exception:
    WARSAW_TZ = timezone(timedelta(hours=1))


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _to_pwr_out(item: PwrItem) -> PwrItemOut:
    due_utc = _ensure_utc(item.due_at)
    due_local_date = due_utc.astimezone(WARSAW_TZ).date()
    today_local = datetime.now(WARSAW_TZ).date()
    days_left = (due_local_date - today_local).days
    return PwrItemOut(
        id=item.id,
        owner_id=item.owner_id,
        visibility=item.visibility,
        title=item.title,
        course=item.course,
        kind=item.kind,
        due_at=due_utc,
        location=item.location,
        notes=item.notes,
        color=item.color,
        completed=item.completed,
        days_left=days_left,
    )


def _unfold_ics_lines(raw: str) -> list[str]:
    """Unfold RFC 5545 folded iCalendar lines (CRLF + space/tab)."""
    raw = raw.replace("\r\n", "\n").replace("\r", "\n")
    unfolded: list[str] = []
    for line in raw.split("\n"):
        if (line.startswith(" ") or line.startswith("\t")) and unfolded:
            unfolded[-1] += line[1:]
        else:
            unfolded.append(line)
    return unfolded


def _parse_ics_datetime(raw_val: str, params: str) -> tuple[datetime, bool]:
    """Parse DTSTART/DTEND from USOS/JSOS/Plan PWr .ics exports."""
    val = raw_val.strip()
    if len(val) == 8 and val.isdigit():
        d = date(int(val[0:4]), int(val[4:6]), int(val[6:8]))
        dt = datetime(d.year, d.month, d.day, 0, 0, tzinfo=WARSAW_TZ)
        return dt.astimezone(timezone.utc), True

    if val.endswith("Z"):
        dt = datetime.strptime(val, "%Y%m%dT%H%M%SZ").replace(tzinfo=timezone.utc)
        return dt, False

    tz = WARSAW_TZ
    if "TZID=" in params.upper():
        for part in params.split(";"):
            if part.upper().startswith("TZID="):
                tz_name = part.split("=", 1)[1].strip().strip('"').strip("'")
                try:
                    tz = ZoneInfo(tz_name)
                except Exception:
                    tz = WARSAW_TZ

    dt = datetime.strptime(val[:15], "%Y%m%dT%H%M%S").replace(tzinfo=tz)
    return dt.astimezone(timezone.utc), False


def _parse_rrule(rrule: str) -> tuple[str, str | None]:
    parts = dict(p.split("=", 1) for p in rrule.upper().split(";") if "=" in p)
    freq = parts.get("FREQ", "")
    interval = int(parts.get("INTERVAL", "1") or "1")
    recurrence = "none"
    if freq == "DAILY":
        recurrence = "daily"
    elif freq == "WEEKLY":
        recurrence = "biweekly" if interval >= 2 else "weekly"
    elif freq == "MONTHLY":
        recurrence = "monthly"
    elif freq == "YEARLY":
        recurrence = "yearly"

    until_iso: str | None = None
    until_raw = parts.get("UNTIL")
    if until_raw and len(until_raw) >= 8 and until_raw[:8].isdigit():
        until_iso = f"{until_raw[0:4]}-{until_raw[4:6]}-{until_raw[6:8]}"

    return recurrence, until_iso


def _unescape_ics(text: str) -> str:
    return text.replace("\\n", "\n").replace("\\,", ",").replace("\\;", ";").replace("\\\\", "\\").strip()


@router.get("/items", response_model=list[PwrItemOut])
async def list_pwr_items(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[PwrItemOut]:
    rows = (
        await db.execute(
            select(PwrItem)
            .where(or_(PwrItem.visibility == "shared", PwrItem.owner_id == current_user.id))
            .order_by(asc(PwrItem.completed), asc(PwrItem.due_at))
        )
    ).scalars().all()
    return [_to_pwr_out(r) for r in rows]


@router.post("/items", response_model=PwrItemOut, status_code=status.HTTP_201_CREATED)
async def create_pwr_item(
    payload: PwrItemCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> PwrItemOut:
    item = PwrItem(
        owner_id=current_user.id,
        visibility=payload.visibility,
        title=payload.title.strip(),
        course=payload.course.strip() or "PWr",
        kind=payload.kind,
        due_at=_ensure_utc(payload.due_at),
        location=payload.location.strip() if payload.location else None,
        notes=payload.notes.strip() if payload.notes else None,
        color=payload.color,
    )
    db.add(item)
    await db.commit()
    await db.refresh(item)
    msg = {"type": "pwr.changed", "payload": {"action": "created", "id": item.id}}
    if item.visibility == "shared":
        await ws_manager.broadcast(msg)
    else:
        await ws_manager.send_to_user(current_user.id, msg)
    return _to_pwr_out(item)


@router.patch("/items/{item_id}", response_model=PwrItemOut)
async def update_pwr_item(
    item_id: int,
    payload: PwrItemUpdate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> PwrItemOut:
    item = (await db.execute(select(PwrItem).where(PwrItem.id == item_id))).scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Nie znaleziono terminu PWr.")
    if item.visibility == "private" and item.owner_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Brak dostępu.")

    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        if k == "due_at" and v is not None:
            v = _ensure_utc(v)
        elif isinstance(v, str):
            v = v.strip()
        setattr(item, k, v)

    await db.commit()
    await db.refresh(item)
    await ws_manager.broadcast({"type": "pwr.changed", "payload": {"action": "updated", "id": item.id}})
    return _to_pwr_out(item)


@router.delete("/items/{item_id}")
async def delete_pwr_item(
    item_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict[str, bool]:
    item = (await db.execute(select(PwrItem).where(PwrItem.id == item_id))).scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Nie znaleziono terminu PWr.")
    if item.visibility == "private" and item.owner_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Brak dostępu.")

    await db.delete(item)
    await db.commit()
    await ws_manager.broadcast({"type": "pwr.changed", "payload": {"action": "deleted", "id": item_id}})
    return {"ok": True}


def _validate_public_ics_url(url: str) -> str:
    clean = url.strip()
    if clean.lower().startswith("webcal://"):
        clean = "https://" + clean[9:]
    parsed = urlparse(clean)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Podaj poprawny link zaczynający się od https:// (np. z USOS PWr).",
        )
    host = parsed.hostname.lower()
    if host in ("localhost", "127.0.0.1", "::1") or host.endswith(".local"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Niedozwolony adres URL.")
    try:
        infos = socket.getaddrinfo(host, None)
        for info in infos:
            ip = ipaddress.ip_address(info[4][0])
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Niedozwolony adres URL.")
    except HTTPException:
        raise
    except Exception:
        pass
    return clean


async def _import_ics_text(
    ics_content: str,
    visibility: str,
    color: str,
    current_user: User,
    db: AsyncSession,
) -> IcsImportResult:
    lines = _unfold_ics_lines(ics_content)
    parsed_events: list[dict[str, str]] = []
    current: dict[str, str] | None = None

    for line in lines:
        stripped = line.strip()
        if stripped == "BEGIN:VEVENT":
            current = {}
            continue
        if stripped == "END:VEVENT":
            if current and "SUMMARY" in current and "DTSTART" in current:
                parsed_events.append(current)
            current = None
            continue
        if current is None or ":" not in stripped:
            continue

        key_part, val = stripped.split(":", 1)
        if ";" in key_part:
            key, params = key_part.split(";", 1)
        else:
            key, params = key_part, ""
        key_up = key.upper()
        current[key_up] = val
        if params:
            current[f"{key_up}__PARAMS"] = params

    if not parsed_events:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Nie znaleziono żadnych zajęć (VEVENT) w kalendarzu .ics.",
        )

    existing = (
        await db.execute(
            select(CalendarEvent).where(
                CalendarEvent.owner_id == current_user.id,
                CalendarEvent.category == "pwr",
            )
        )
    ).scalars().all()
    existing_keys = {(e.title, _ensure_utc(e.start_at).isoformat()) for e in existing}

    imported = 0
    skipped = 0
    samples: list[str] = []

    for raw_ev in parsed_events:
        try:
            title = _unescape_ics(raw_ev["SUMMARY"])[:200]
            start_dt, all_day = _parse_ics_datetime(raw_ev["DTSTART"], raw_ev.get("DTSTART__PARAMS", ""))
            if "DTEND" in raw_ev:
                end_dt, _ = _parse_ics_datetime(raw_ev["DTEND"], raw_ev.get("DTEND__PARAMS", ""))
            else:
                end_dt = start_dt + timedelta(minutes=90)
        except Exception:
            continue

        dedupe_key = (title, start_dt.isoformat())
        if dedupe_key in existing_keys:
            skipped += 1
            continue

        recurrence, until_iso = _parse_rrule(raw_ev["RRULE"]) if "RRULE" in raw_ev else ("none", None)
        desc = _unescape_ics(raw_ev["DESCRIPTION"]) if "DESCRIPTION" in raw_ev else None
        loc = _unescape_ics(raw_ev["LOCATION"])[:160] if "LOCATION" in raw_ev else None
        # Smart USOS PWr room + building extraction (e.g. "Sala: 125\n... [C-3]" -> "C-3, sala 125")
        if desc and "Sala:" in desc:
            import re
            room_m = re.search(r"Sala:\s*([^\n]+)", desc)
            bldg_m = re.search(r"\[([A-Z]-\d+[a-z]?)\]", desc)
            if room_m and bldg_m:
                loc = f"{bldg_m.group(1)}, sala {room_m.group(1).strip()}"[:160]
            elif room_m:
                loc = f"Sala {room_m.group(1).strip()}"[:160]

        ev = CalendarEvent(
            owner_id=current_user.id,
            visibility=visibility,
            title=title,
            description=desc,
            location=loc,
            category="pwr",
            color=color,
            start_at=start_dt,
            end_at=end_dt,
            all_day=all_day,
            recurrence=recurrence,
            recurrence_until=until_iso,
        )
        db.add(ev)
        existing_keys.add(dedupe_key)
        imported += 1
        if len(samples) < 5:
            samples.append(title)

    await db.commit()
    await ws_manager.broadcast({"type": "calendar.changed", "payload": {"action": "pwr_imported"}})
    return IcsImportResult(imported=imported, skipped_duplicates=skipped, sample_titles=samples)


@router.post("/import-ics", response_model=IcsImportResult)
async def import_pwr_ics(
    payload: IcsImportRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> IcsImportResult:
    return await _import_ics_text(payload.ics_content, payload.visibility, payload.color, current_user, db)


@router.post("/import-ics-url", response_model=IcsImportResult)
async def import_pwr_ics_url(
    payload: IcsUrlImportRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> IcsImportResult:
    clean_url = _validate_public_ics_url(payload.url)
    try:
        async with httpx.AsyncClient(follow_redirects=True, timeout=15.0) as client:
            resp = await client.get(
                clean_url,
                headers={"User-Agent": "TwoDo-Planner/1.0 (+iCal)", "Accept": "text/calendar, text/plain, */*"},
            )
            resp.raise_for_status()
            ics_text = resp.text
    except httpx.HTTPStatusError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Serwer USOS zwrócił błąd HTTP {exc.response.status_code}. Sprawdź czy link i klucz (key=...) są poprawne.",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Nie udało się pobrać planu z podanego linku: {exc}",
        ) from exc

    if "BEGIN:VCALENDAR" not in ics_text and "BEGIN:VEVENT" not in ics_text:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Podany link nie zwrócił poprawnego kalendarza iCal (.ics).",
        )

    # Remember the user's USOS URL so they can re-sync with 1 tap on any device
    prefs = await db.get(UserPreferences, current_user.id)
    if prefs:
        prefs.usos_ics_url = clean_url
    else:
        db.add(UserPreferences(user_id=current_user.id, usos_ics_url=clean_url))
    await db.commit()

    return await _import_ics_text(ics_text, payload.visibility, payload.color, current_user, db)


@router.delete("/imported-events")
async def clear_imported_pwr_events(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict[str, int]:
    res = await db.execute(
        delete(CalendarEvent).where(
            CalendarEvent.owner_id == current_user.id,
            CalendarEvent.category == "pwr",
        )
    )
    await db.commit()
    await ws_manager.broadcast({"type": "calendar.changed", "payload": {"action": "pwr_cleared"}})
    return {"deleted": res.rowcount or 0}


@router.get("/academic-calendar", response_model=PwrAcademicCalendarOut | None)
async def get_pwr_academic_calendar(
    _current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    row = await db.get(PwrAcademicCalendar, 1)
    if not row:
        return None
    return PwrAcademicCalendarOut.model_validate(row)


@router.post("/academic-calendar/sync", response_model=PwrAcademicCalendarOut)
async def sync_pwr_academic_calendar(
    payload: PwrAcademicSyncIn,
    _current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> PwrAcademicCalendarOut:
    url = _validate_public_ics_url(payload.url or PWR_ACADEMIC_CALENDAR_URL)
    try:
        parsed = await fetch_pwr_academic_calendar(url)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Nie udało się pobrać kalendarza akademickiego PWr: {exc}",
        ) from exc

    row = await db.get(PwrAcademicCalendar, 1)
    now = datetime.now(timezone.utc)
    if row:
        row.source_url = parsed["source_url"]
        row.semesters = parsed["semesters"]
        row.days_off = parsed["days_off"]
        row.swaps = parsed["swaps"]
        row.mixed_weeks = parsed["mixed_weeks"]
        row.fetched_at = now
    else:
        row = PwrAcademicCalendar(
            id=1,
            source_url=parsed["source_url"],
            semesters=parsed["semesters"],
            days_off=parsed["days_off"],
            swaps=parsed["swaps"],
            mixed_weeks=parsed["mixed_weeks"],
            fetched_at=now,
        )
        db.add(row)

    # Automatically sync CoupleSettings.pwr_semester_start to the currently active semester (Week 1 = TN)
    today_iso = datetime.now(WARSAW_TZ).date().isoformat()
    active_sem = next(
        (
            s
            for s in parsed["semesters"]
            if s.get("start_date") and s.get("end_date") and s["start_date"] <= today_iso <= s["end_date"]
        ),
        parsed["semesters"][0] if parsed["semesters"] else None,
    )
    if active_sem and (active_sem.get("classes_start") or active_sem.get("start_date")):
        couple = await db.get(CoupleSettings, 1)
        if couple:
            couple.pwr_semester_start = active_sem.get("classes_start") or active_sem["start_date"]
            couple.pwr_odd_week_first = True

    await db.commit()
    await db.refresh(row)
    await ws_manager.broadcast({"type": "pwr.changed", "payload": {"action": "academic_calendar_synced"}})
    return PwrAcademicCalendarOut.model_validate(row)
