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


def test_tasks_privacy_and_shared_sync(tokens_and_client):
    c, dev_h, partner_h = tokens_and_client

    # Developer creates a private task and a shared task
    priv = c.post(
        "/api/tasks",
        json={"title": "Tajny prezent urodzinowy", "visibility": "private", "due_date": "2026-12-28"},
        headers=dev_h,
    )
    assert priv.status_code == 201
    priv_id = priv.json()["id"]

    shared = c.post(
        "/api/tasks",
        json={
            "title": "Kupić szampana na Sylwestra",
            "visibility": "shared",
            "due_date": "2026-12-31",
            "subtasks": [{"id": "s1", "title": "Wybrać bezalkoholowy lub prosecco", "done": False}],
        },
        headers=dev_h,
    )
    assert shared.status_code == 201
    shared_id = shared.json()["id"]

    # Partner sees ONLY shared task, NOT private task
    p_tasks = c.get("/api/tasks", headers=partner_h).json()
    p_ids = [t["id"] for t in p_tasks]
    assert shared_id in p_ids
    assert priv_id not in p_ids

    # Partner cannot modify or delete Developer's private task
    assert c.patch(f"/api/tasks/{priv_id}", json={"completed": True}, headers=partner_h).status_code == 403
    assert c.delete(f"/api/tasks/{priv_id}", headers=partner_h).status_code == 403

    # Partner CAN complete shared task
    upd = c.patch(f"/api/tasks/{shared_id}", json={"completed": True}, headers=partner_h)
    assert upd.status_code == 200
    assert upd.json()["completed"] is True


def test_groceries_live_and_clear_checked(tokens_and_client):
    c, dev_h, partner_h = tokens_and_client

    g1 = c.post(
        "/api/groceries",
        json={"name": "Mleko owsiane", "quantity": 2, "unit": "l", "category": "Nabiał", "visibility": "shared"},
        headers=dev_h,
    )
    assert g1.status_code == 201
    g1_id = g1.json()["id"]

    # Partner sees it and checks it off in store
    p_list = c.get("/api/groceries", headers=partner_h).json()
    assert any(i["id"] == g1_id for i in p_list)

    checked = c.patch(f"/api/groceries/{g1_id}", json={"checked": True}, headers=partner_h)
    assert checked.status_code == 200
    assert checked.json()["checked"] is True
    assert checked.json()["checked_by_id"] is not None

    # Clear checked removes it
    cleared = c.post("/api/groceries/clear-checked", headers=dev_h)
    assert cleared.status_code == 200
    assert cleared.json()["deleted"] >= 1
    assert all(i["id"] != g1_id for i in c.get("/api/groceries", headers=dev_h).json())


def test_calendar_recurrence_and_couple_free_slots(tokens_and_client):
    c, dev_h, partner_h = tokens_and_client

    # Developer adds a PRIVATE biweekly PWr class on 2026-12-28 10:00–12:00 CET (+01:00)
    ev1 = c.post(
        "/api/calendar/events",
        json={
            "title": "Laboratorium PWr (TN)",
            "visibility": "private",
            "category": "pwr",
            "color": "sage",
            "start_at": "2026-12-28T10:00:00+01:00",
            "end_at": "2026-12-28T12:00:00+01:00",
            "recurrence": "biweekly",
        },
        headers=dev_h,
    )
    assert ev1.status_code == 201

    # Partner adds a SHARED event 15:00–17:00 CET
    ev2 = c.post(
        "/api/calendar/events",
        json={
            "title": "Kawa na mieście",
            "visibility": "shared",
            "category": "date",
            "color": "blush",
            "start_at": "2026-12-28T15:00:00+01:00",
            "end_at": "2026-12-28T17:00:00+01:00",
            "recurrence": "none",
        },
        headers=partner_h,
    )
    assert ev2.status_code == 201

    # Developer sees biweekly class expand across 4 weeks (2026-12-28 and 2027-01-11)
    expanded = c.get("/api/calendar/events?start=2026-12-28&end=2027-01-20", headers=dev_h).json()
    pwr_dates = [e["occurrence_date"] for e in expanded if e["title"] == "Laboratorium PWr (TN)"]
    assert "2026-12-28" in pwr_dates
    assert "2027-01-11" in pwr_dates

    # Partner does NOT see Developer's private class in /events
    p_events = c.get("/api/calendar/events?start=2026-12-28&end=2026-12-28", headers=partner_h).json()
    assert all(e["title"] != "Laboratorium PWr (TN)" for e in p_events)

    # Free slots for 2026-12-28 (tz_offset_minutes=60) respect BOTH busy intervals:
    # Free: 08:00-10:00, 12:00-15:00, 17:00-22:00
    slots = c.get("/api/calendar/free-slots?date=2026-12-28&tz_offset_minutes=60", headers=partner_h).json()
    pairs = [(s["start_time"], s["end_time"]) for s in slots]
    assert pairs == [("08:00", "10:00"), ("12:00", "15:00"), ("17:00", "22:00")]

    # All-day event created in CET (+01:00) -> 2026-12-27T23:00:00Z must stay on 2026-12-28, NOT shift to Dec 27
    allday = c.post(
        "/api/calendar/events",
        json={
            "title": "Rocznica całodniowa",
            "visibility": "shared",
            "category": "birthday",
            "color": "blush",
            "start_at": "2026-12-27T23:00:00.000Z",
            "end_at": "2026-12-28T22:59:59.000Z",
            "all_day": True,
            "recurrence": "none",
        },
        headers=dev_h,
    )
    assert allday.status_code == 201
    assert allday.json()["occurrence_date"] == "2026-12-28"

    dec28 = c.get("/api/calendar/events?start=2026-12-28&end=2026-12-28", headers=partner_h).json()
    found = [e for e in dec28 if e["title"] == "Rocznica całodniowa"]
    assert len(found) == 1
    assert found[0]["occurrence_date"] == "2026-12-28"
    assert found[0]["all_day"] is True
