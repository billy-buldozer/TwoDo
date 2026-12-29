import asyncio
import logging
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import delete, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import AsyncSessionLocal
from app.models.couple_extras import ChallengeItem, PushDeliveryLog, PushSubscription
from app.models.habits import Habit, HabitLog
from app.models.lists import UserPreferences
from app.models.planner import CalendarEvent, TaskItem
from app.models.user import User
from app.routers.calendar import _expand_event
from app.services.push import send_push_to_user

logger = logging.getLogger(__name__)

try:
    LOCAL_TZ = ZoneInfo("Europe/Warsaw")
except Exception:
    LOCAL_TZ = timezone(timedelta(hours=1))


def _plural_pl(count: int, one: str, few: str, many: str) -> str:
    n = abs(int(count))
    mod10 = n % 10
    mod100 = n % 100
    if n == 1:
        word = one
    elif 2 <= mod10 <= 4 and not (12 <= mod100 <= 14):
        word = few
    else:
        word = many
    return f"{count} {word}"


def _parse_hhmm(hhmm: str) -> tuple[int, int] | None:
    try:
        h_s, m_s = hhmm.strip().split(":", 1)
        h, m = int(h_s), int(m_s)
        if 0 <= h <= 23 and 0 <= m <= 59:
            return h, m
    except Exception:
        pass
    return None


async def _already_delivered(db: AsyncSession, dedupe_key: str) -> bool:
    existing = (
        await db.execute(select(PushDeliveryLog.id).where(PushDeliveryLog.dedupe_key == dedupe_key))
    ).scalar_one_or_none()
    return existing is not None


async def _mark_delivered(db: AsyncSession, dedupe_key: str) -> None:
    db.add(PushDeliveryLog(dedupe_key=dedupe_key))
    await db.commit()


async def run_scheduler_tick(db: AsyncSession, now_utc: datetime | None = None) -> dict[str, int]:
    """
    Single scheduler pass:
    1. Morning Daily Summary push for users with daily_summary_enabled=True around their configured HH:MM.
    2. Calendar Event reminders (timed events within reminder_minutes before start; all-day events at 09:00 local).
    """
    now_utc = now_utc or datetime.now(timezone.utc)
    now_local = now_utc.astimezone(LOCAL_TZ)
    today_date = now_local.date()
    today_iso = today_date.isoformat()

    stats = {"daily_summaries": 0, "calendar_reminders": 0}

    # Only process users that actually have at least 1 push subscription
    sub_user_ids = set(
        (await db.execute(select(PushSubscription.user_id).distinct())).scalars().all()
    )
    if not sub_user_ids:
        return stats

    users = (await db.execute(select(User).where(User.id.in_(sub_user_ids)))).scalars().all()
    users_by_id = {u.id: u for u in users}

    # ─── 1. DAILY SUMMARY ───────────────────────────────────────────
    for u in users:
        prefs = await db.get(UserPreferences, u.id)
        enabled = prefs.daily_summary_enabled if prefs else True
        summary_time = prefs.daily_summary_time if prefs else "08:30"
        if not enabled:
            continue

        parsed = _parse_hhmm(summary_time)
        if not parsed:
            continue
        target_min = parsed[0] * 60 + parsed[1]
        now_min = now_local.hour * 60 + now_local.minute
        # Fire once inside a 15-minute window starting at configured summary_time
        if not (target_min <= now_min < target_min + 15):
            continue

        dedupe_key = f"daily_summary:{u.id}:{today_iso}"
        if await _already_delivered(db, dedupe_key):
            continue

        # Count today's open tasks, calendar events, challenges, and remaining habits
        open_tasks = (
            await db.execute(
                select(TaskItem).where(
                    or_(TaskItem.visibility == "shared", TaskItem.owner_id == u.id),
                    TaskItem.completed.is_(False),
                    or_(TaskItem.due_date == today_iso, TaskItem.due_date.is_(None)),
                )
            )
        ).scalars().all()

        raw_events = (
            await db.execute(
                select(CalendarEvent).where(
                    or_(CalendarEvent.visibility == "shared", CalendarEvent.owner_id == u.id)
                )
            )
        ).scalars().all()
        today_events_count = 0
        for ev in raw_events:
            for occ in _expand_event(ev, today_date, today_date):
                if occ.occurrence_date == today_iso:
                    today_events_count += 1

        open_challenges = (
            await db.execute(
                select(ChallengeItem).where(
                    or_(ChallengeItem.visibility == "shared", ChallengeItem.owner_id == u.id),
                    ChallengeItem.completed.is_(False),
                )
            )
        ).scalars().all()
        today_challenges = [
            ch for ch in open_challenges if ch.due_date == today_iso or ch.timeframe == "daily"
        ]

        habits = (
            await db.execute(
                select(Habit).where(
                    or_(Habit.visibility == "shared", Habit.owner_id == u.id),
                    Habit.archived.is_(False),
                )
            )
        ).scalars().all()
        done_habit_ids = set(
            (
                await db.execute(
                    select(HabitLog.habit_id).where(
                        HabitLog.user_id == u.id,
                        HabitLog.log_date == today_iso,
                    )
                )
            ).scalars().all()
        )
        habits_left = sum(1 for h in habits if h.id not in done_habit_ids)

        parts: list[str] = []
        if today_events_count:
            parts.append(_plural_pl(today_events_count, "wydarzenie", "wydarzenia", "wydarzeń"))
        if open_tasks:
            parts.append(_plural_pl(len(open_tasks), "zadanie", "zadania", "zadań"))
        if today_challenges:
            parts.append(_plural_pl(len(today_challenges), "wyzwanie na dziś", "wyzwania na dziś", "wyzwań na dziś"))
        if habits_left:
            parts.append(_plural_pl(habits_left, "nawyk", "nawyki", "nawyków"))

        body = (
            f"Dziś czeka: {', '.join(parts)}."
            if parts
            else "Wolny dzień — brak zaległych zadań i wydarzeń. Miłego dnia! ✨"
        )
        sent = await send_push_to_user(
            db,
            u.id,
            title=f"🌅 Dzień dobry, {u.display_name}!",
            body=body,
        )
        await _mark_delivered(db, dedupe_key)
        if sent > 0:
            stats["daily_summaries"] += 1

    # ─── 2. CALENDAR EVENT REMINDERS ────────────────────────────────
    events_with_rem = (
        await db.execute(
            select(CalendarEvent).where(
                CalendarEvent.reminder_minutes.is_not(None),
                CalendarEvent.reminder_minutes > 0,
            )
        )
    ).scalars().all()

    win_start = today_date - timedelta(days=1)
    win_end = today_date + timedelta(days=2)

    for ev in events_with_rem:
        rem_min = ev.reminder_minutes or 0
        if rem_min <= 0:
            continue

        recipient_ids = list(users_by_id.keys()) if ev.visibility == "shared" else (
            [ev.owner_id] if ev.owner_id in users_by_id else []
        )
        if not recipient_ids:
            continue

        for occ in _expand_event(ev, win_start, win_end):
            occ_date = occ.occurrence_date or occ.start_at.astimezone(LOCAL_TZ).date().isoformat()

            if occ.all_day:
                # Remind for all-day events on that morning between 09:00 and 09:15 local time
                if occ_date != today_iso:
                    continue
                now_min = now_local.hour * 60 + now_local.minute
                if not (9 * 60 <= now_min < 9 * 60 + 15):
                    continue
                title = f"📅 Dziś cały dzień: {occ.title}"
                body = f"📍 {occ.location}" if occ.location else "Wydarzenie całodniowe w TwoDo"
            else:
                secs_until = (occ.start_at - now_utc).total_seconds()
                # Fire if within [reminder_minutes before start, 5 min past start]
                if not (-300 <= secs_until <= rem_min * 60):
                    continue
                mins_left = max(0, round(secs_until / 60))
                start_hhmm = occ.start_at.astimezone(LOCAL_TZ).strftime("%H:%M")
                if mins_left <= 1:
                    title = f"⏰ Zaraz startuje: {occ.title}"
                elif mins_left >= 60:
                    hrs = round(mins_left / 60)
                    title = f"📅 Za {_plural_pl(hrs, 'godzinę', 'godziny', 'godzin')}: {occ.title}"
                else:
                    title = f"📅 Za {mins_left} min: {occ.title}"
                body = f"Godzina {start_hhmm}" + (f" • 📍 {occ.location}" if occ.location else "")

            for uid in recipient_ids:
                dedupe_key = f"cal_reminder:{ev.id}:{occ_date}:{uid}"
                if await _already_delivered(db, dedupe_key):
                    continue
                sent = await send_push_to_user(db, uid, title=title, body=body)
                await _mark_delivered(db, dedupe_key)
                if sent > 0:
                    stats["calendar_reminders"] += 1

    # Prune old dedupe rows (>14 days) so table stays tiny
    cutoff = now_utc - timedelta(days=14)
    await db.execute(delete(PushDeliveryLog).where(PushDeliveryLog.sent_at < cutoff))
    await db.commit()

    return stats


async def push_scheduler_loop(interval_seconds: int = 45) -> None:
    """Background loop running inside FastAPI lifespan."""
    await asyncio.sleep(5)
    while True:
        try:
            async with AsyncSessionLocal() as db:
                await run_scheduler_tick(db)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            logger.warning("Push scheduler tick error: %s", exc)
        await asyncio.sleep(interval_seconds)
