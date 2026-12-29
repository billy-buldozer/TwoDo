import os
import tempfile
import pytest
from fastapi.testclient import TestClient

_tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_tmp_db.close()
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{_tmp_db.name}"

from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def tokens_and_client():
    with TestClient(app) as c:
        d_tok = c.post("/api/auth/login", json={"username": "antoni", "password": "twodo123"}).json()["access_token"]
        p_tok = c.post("/api/auth/login", json={"username": "partnerka", "password": "twodo123"}).json()["access_token"]
        yield c, {"Authorization": f"Bearer {d_tok}"}, {"Authorization": f"Bearer {p_tok}"}
    try:
        os.unlink(_tmp_db.name)
    except OSError:
        pass


def test_books_and_watchlist(tokens_and_client):
    c, dev_h, partner_h = tokens_and_client

    # Books
    b = c.post(
        "/api/books",
        json={"title": "The Little Prince", "author": "Saint-Exupéry", "status": "to_read", "spine_color": "blue"},
        headers=dev_h,
    )
    assert b.status_code == 200
    bid = b.json()["id"]
    upd = c.patch(f"/api/books/{bid}", json={"status": "reading"}, headers=partner_h)
    assert upd.status_code == 200
    assert upd.json()["status"] == "reading"

    # Watchlist with seasons + 5-star rating
    w = c.post(
        "/api/watchlist",
        json={"title": "The Bear", "media_type": "tv", "total_seasons": 3, "watched_seasons": [1, 2], "status": "watching"},
        headers=dev_h,
    )
    assert w.status_code == 200
    wid = w.json()["id"]
    fin = c.patch(f"/api/watchlist/{wid}", json={"status": "finished", "watched_seasons": [1, 2, 3], "rating": 5}, headers=partner_h)
    assert fin.status_code == 200
    assert fin.json()["rating"] == 5
    assert fin.json()["completed_at"] is not None


def test_wishlist_secret_reservation_and_journal_privacy(tokens_and_client):
    c, dev_h, partner_h = tokens_and_client

    # Partner adds a wishlist item
    item = c.post(
        "/api/wishlist",
        json={"title": "Running shoes", "price": 450, "currency": "zł", "wait_days": 7},
        headers=partner_h,
    ).json()
    iid = item["id"]

    # Dev secretly reserves partner's gift
    res = c.post(f"/api/wishlist/{iid}/toggle-reserve", headers=dev_h)
    assert res.status_code == 200
    assert res.json()["reserved_by_me"] is True

    # Owner (partner) must NOT see the secret reservation!
    partner_list = c.get("/api/wishlist", headers=partner_h).json()
    partner_item = next(x for x in partner_list if x["id"] == iid)
    assert partner_item["reserved_by_me"] is False
    assert partner_item["reserved_by_partner_visible"] is False

    # Journal is strictly private
    j = c.put(
        "/api/journal",
        json={"entry_date": "2026-12-27", "title": "Secret day", "content": "Only for me", "mood": "😊"},
        headers=partner_h,
    )
    assert j.status_code == 200
    assert len(c.get("/api/journal", headers=partner_h).json()) == 1
    assert len(c.get("/api/journal", headers=dev_h).json()) == 0


def test_notes_questions_and_gift_calendar(tokens_and_client):
    c, dev_h, partner_h = tokens_and_client

    # Notes
    n = c.post("/api/notes", json={"title": "Weekend Trip", "content": "- [ ] Book cabin", "pinned": True}, headers=dev_h)
    assert n.status_code == 200
    assert n.json()["pinned"] is True

    # Seeded Questions + both partners answer
    qs = c.get("/api/questions", headers=dev_h).json()
    assert len(qs) >= 5
    qid = qs[0]["id"]
    c.post(f"/api/questions/{qid}/answer", json={"text": "Kawa i spacer"}, headers=dev_h)
    ans = c.post(f"/api/questions/{qid}/answer", json={"text": "Lenistwo i dobry film"}, headers=partner_h)
    assert ans.status_code == 200
    assert len(ans.json()["answers"]) == 2

    # Gift Calendar
    gc = c.post(
        "/api/gift-calendars",
        json={"title": "Dla Ciebie", "theme": "purple", "start_date": "2026-12-20", "total_days": 12},
        headers=dev_h,
    )
    assert gc.status_code == 200
    assert len(gc.json()["doors"]) == 12


def test_custom_user_lists_and_theme_preferences(tokens_and_client):
    c, dev_h, partner_h = tokens_and_client

    # Starts empty on a fresh DB!
    assert c.get("/api/lists", headers=dev_h).json() == []

    # Create two personalized lists (one shared, one private journal)
    l1 = c.post(
        "/api/lists",
        json={
            "kind": "daily_tasks",
            "name": "Moje Zadania",
            "icon": "check",
            "color": "#E5537A",
            "visibility": "shared",
            "settings": {"carry_over_unfinished": True},
        },
        headers=dev_h,
    )
    assert l1.status_code == 200
    l1_id = l1.json()["id"]

    l2 = c.post(
        "/api/lists",
        json={"kind": "journal", "name": "Sekretny Dziennik", "icon": "journal", "color": "app", "visibility": "shared"},
        headers=partner_h,
    )
    assert l2.status_code == 200
    # Journal is forced private!
    assert l2.json()["visibility"] == "private"

    # Dev only sees shared l1, partner sees both l1 and her own l2
    assert len(c.get("/api/lists", headers=dev_h).json()) == 1
    assert len(c.get("/api/lists", headers=partner_h).json()) == 2

    # Measurable resolution (Save 1000 PLN +50 PLN)
    res = c.post(
        "/api/resolutions",
        json={
            "title": "Save 1.000 PLN",
            "category": "Finanse",
            "year": 2027,
            "target_value": 1000,
            "current_value": 0,
            "step_value": 50,
            "unit": "PLN",
            "list_id": l1_id,
        },
        headers=dev_h,
    )
    assert res.status_code == 201
    rid = res.json()["id"]
    stepped = c.patch(f"/api/resolutions/{rid}", json={"current_value": 250}, headers=dev_h).json()
    assert stepped["progress"] == 25

    # Theme & Settings preferences
    prefs = c.patch(
        "/api/preferences",
        json={
            "theme_color": "#7C5CFA",
            "appearance": "tinted",
            "home_layout": "grid",
            "week_starts_on": "sunday",
            "use_24h": False,
            "daily_summary_time": "09:15",
        },
        headers=partner_h,
    )
    assert prefs.status_code == 200
    assert prefs.json()["theme_color"] == "#7C5CFA"
    assert prefs.json()["home_layout"] == "grid"
    assert prefs.json()["use_24h"] is False


def test_phase5_dates_budget_milestones_and_web_push(tokens_and_client):
    c, dev_h, partner_h = tokens_and_client

    # Dates & Bucket List
    d = c.post(
        "/api/dates",
        json={"title": "Piknik na Pergoli", "kind": "date", "budget": "€", "location": "Wrocław"},
        headers=dev_h,
    )
    assert d.status_code == 200
    did = d.json()["id"]
    assert c.patch(f"/api/dates/{did}", json={"completed": True}, headers=partner_h).json()["completed"] is True

    # Budget & 50/50 settlement
    e = c.post(
        "/api/expenses",
        json={"title": "Kolacja sushi", "amount": 180.0, "category": "Randki", "split_mode": "half", "expense_date": "2026-12-27"},
        headers=dev_h,
    )
    assert e.status_code == 200
    settled = c.post("/api/expenses/settle-all", headers=partner_h)
    assert settled.status_code == 200
    assert settled.json()["settled"] >= 1

    # Couple Milestones
    m = c.post(
        "/api/milestones",
        json={"title": "Pierwsza randka", "emoji": "💕", "milestone_date": "2024-06-14", "recurring_yearly": True},
        headers=dev_h,
    )
    assert m.status_code == 200
    assert len(c.get("/api/milestones", headers=partner_h).json()) >= 1

    # Web Push VAPID auto-generation + subscribe
    vk = c.get("/api/push/vapid-public-key", headers=dev_h)
    assert vk.status_code == 200
    assert len(vk.json()["public_key"]) > 30
    sub = c.post(
        "/api/push/subscribe",
        json={"endpoint": "https://push.example.test/sub/1", "p256dh": "abc", "auth": "def"},
        headers=dev_h,
    )
    assert sub.status_code == 200
    assert c.get("/api/push/status", headers=dev_h).json()["subscribed_devices"] == 1


def test_challenges_daily_yearly_and_partner_assignment(tokens_and_client):
    c, dev_h, partner_h = tokens_and_client

    # Create a custom "Wyzwania" list
    lst = c.post(
        "/api/lists",
        json={"kind": "challenges", "name": "Nasze Wyzwania", "icon": "trophy", "color": "app"},
        headers=dev_h,
    )
    assert lst.status_code == 200
    list_id = lst.json()["id"]

    # Create a 1-day measurable challenge (5 km walk today) for partner
    ch1 = c.post(
        "/api/challenges",
        json={
            "title": "Dziś 5 km na pieszo",
            "emoji": "🚶",
            "timeframe": "daily",
            "mode": "for_partner",
            "due_date": "2026-12-29",
            "target_value": 5,
            "step_value": 2.5,
            "unit": "km",
            "reward": "Gorąca czekolada",
            "list_id": list_id,
        },
        headers=dev_h,
    )
    assert ch1.status_code == 201
    ch1_id = ch1.json()["id"]
    assert ch1.json()["completed"] is False

    # Partner sees it and logs progress twice -> auto-completes at 5 km!
    p_list = c.get("/api/challenges", headers=partner_h).json()
    assert any(i["id"] == ch1_id for i in p_list)

    step1 = c.patch(f"/api/challenges/{ch1_id}", json={"current_value": 2.5}, headers=partner_h)
    assert step1.status_code == 200
    assert step1.json()["completed"] is False

    step2 = c.patch(f"/api/challenges/{ch1_id}", json={"current_value": 5.0}, headers=partner_h)
    assert step2.status_code == 200
    assert step2.json()["completed"] is True
    assert step2.json()["completed_at"] is not None

    # Private solo yearly challenge stays hidden from partner
    priv = c.post(
        "/api/challenges",
        json={
            "title": "Przeczytać 15 książek do końca roku",
            "timeframe": "yearly",
            "mode": "solo",
            "visibility": "private",
            "due_date": "2026-12-31",
            "target_value": 15,
            "unit": "książek",
        },
        headers=dev_h,
    )
    assert priv.status_code == 201
    priv_id = priv.json()["id"]
    assert all(i["id"] != priv_id for i in c.get("/api/challenges", headers=partner_h).json())
    assert c.delete(f"/api/challenges/{priv_id}", headers=dev_h).status_code == 200


def test_push_scheduler_daily_summary_and_calendar_reminders(tokens_and_client, monkeypatch):
    import asyncio
    from datetime import datetime, timezone

    from app.database import AsyncSessionLocal
    from app.services import push_scheduler

    c, dev_h, _ = tokens_and_client

    # Ensure dev has a push subscription and daily summary at 08:30
    c.post(
        "/api/push/subscribe",
        json={"endpoint": "https://push.example.test/sub/sched", "p256dh": "abc", "auth": "def"},
        headers=dev_h,
    )
    c.patch(
        "/api/preferences",
        json={"daily_summary_enabled": True, "daily_summary_time": "08:30"},
        headers=dev_h,
    )
    # Create an event on 2026-12-30 at 09:00 CET (+01:00) with 60 min reminder
    ev = c.post(
        "/api/calendar/events",
        json={
            "title": "Poranna kawa z Madziulą",
            "visibility": "shared",
            "category": "date",
            "color": "blush",
            "start_at": "2026-12-30T09:00:00+01:00",
            "end_at": "2026-12-30T10:00:00+01:00",
            "reminder_minutes": 60,
        },
        headers=dev_h,
    )
    assert ev.status_code == 201

    delivered: list[tuple[int, str, str]] = []

    async def _fake_send(_db, user_id: int, title: str, body: str, url: str = "/") -> int:
        delivered.append((user_id, title, body))
        return 1

    monkeypatch.setattr(push_scheduler, "send_push_to_user", _fake_send)

    # Tick at 08:35 CET (07:35 UTC) -> fires BOTH 08:30 Daily Summary AND 60-min reminder for 09:00 event
    tick_time = datetime(2026, 12, 30, 7, 35, 0, tzinfo=timezone.utc)

    async def _run():
        async with AsyncSessionLocal() as db:
            first = await push_scheduler.run_scheduler_tick(db, now_utc=tick_time)
            second = await push_scheduler.run_scheduler_tick(db, now_utc=tick_time)
            return first, second

    first, second = asyncio.run(_run())
    assert first["daily_summaries"] >= 1
    assert first["calendar_reminders"] >= 1
    # Second tick at the same time must NOT duplicate notifications
    assert second["daily_summaries"] == 0
    assert second["calendar_reminders"] == 0
    assert any("Dzień dobry" in t for _, t, _ in delivered)
    assert any("Poranna kawa z Madziulą" in t for _, t, _ in delivered)




