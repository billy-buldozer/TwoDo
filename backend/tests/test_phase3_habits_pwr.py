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


def test_habits_shared_challenge_and_stats(tokens_and_client):
    c, dev_h, partner_h = tokens_and_client

    # Shared couple challenge: 30 days no sweets
    h = c.post(
        "/api/habits",
        json={
            "title": "30 dni bez słodyczy",
            "icon": "🍬",
            "color": "blush",
            "visibility": "shared",
            "kind": "boolean",
            "challenge_days": 30,
        },
        headers=dev_h,
    )
    assert h.status_code == 201
    hid = h.json()["id"]

    # Both log consecutive days
    c.post(f"/api/habits/{hid}/log", json={"log_date": "2026-12-26"}, headers=dev_h)
    c.post(f"/api/habits/{hid}/log", json={"log_date": "2026-12-27"}, headers=dev_h)
    c.post(f"/api/habits/{hid}/log", json={"log_date": "2026-12-27"}, headers=partner_h)

    listed = c.get("/api/habits?today=2026-12-27", headers=dev_h).json()
    item = next(x for x in listed if x["id"] == hid)
    assert item["my_streak"] == 2
    assert item["partner_streak"] == 1
    assert item["my_total_days"] == 2

    # Counter habit (water)
    w = c.post(
        "/api/habits",
        json={
            "title": "Woda",
            "icon": "💧",
            "visibility": "private",
            "kind": "counter",
            "target_value": 8,
            "unit": "szkl.",
        },
        headers=dev_h,
    )
    assert w.status_code == 201
    wid = w.json()["id"]
    log_res = c.post(f"/api/habits/{wid}/log", json={"log_date": "2026-12-27", "delta": 3}, headers=dev_h)
    assert log_res.json()["my_week"]["2026-12-27"] == 3

    # Stats endpoint
    stats = c.get("/api/habits/stats?today=2026-12-27", headers=dev_h).json()
    assert len(stats["days"]) == 14
    assert stats["best_streak"] >= 2
    assert stats["shared_challenges_count"] >= 1


def test_resolutions_and_milestones(tokens_and_client):
    c, dev_h, partner_h = tokens_and_client

    res = c.post(
        "/api/resolutions",
        json={
            "title": "Wakacje we Włoszech 2027",
            "year": 2027,
            "category": "Podróże",
            "visibility": "shared",
            "milestones": [
                {"id": "m1", "title": "Kupić bilety", "done": True},
                {"id": "m2", "title": "Zarezerwować nocleg", "done": False},
            ],
        },
        headers=dev_h,
    )
    assert res.status_code == 201
    assert res.json()["progress"] == 50

    rid = res.json()["id"]
    # Partner completes second milestone -> progress jumps to 100%
    upd = c.patch(
        f"/api/resolutions/{rid}",
        json={
            "milestones": [
                {"id": "m1", "title": "Kupić bilety", "done": True},
                {"id": "m2", "title": "Zarezerwować nocleg", "done": True},
            ]
        },
        headers=partner_h,
    )
    assert upd.status_code == 200
    assert upd.json()["progress"] == 100
    assert upd.json()["completed"] is True


def test_pwr_items_and_ics_import(tokens_and_client):
    c, dev_h, _partner_h = tokens_and_client

    exam = c.post(
        "/api/pwr/items",
        json={
            "title": "Egzamin końcowy",
            "course": "Systemy Operacyjne",
            "kind": "exam",
            "due_at": "2027-01-25T09:00:00+01:00",
            "location": "C-13 s. 2.15",
        },
        headers=dev_h,
    )
    assert exam.status_code == 201
    assert exam.json()["days_left"] >= 0

    sample_ics = """BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//PWr USOS//PL
BEGIN:VEVENT
SUMMARY:Systemy Operacyjne - Laboratorium
DTSTART;TZID=Europe/Warsaw:20261228T111500
DTEND;TZID=Europe/Warsaw:20261228T125500
LOCATION:C-13 s. 1.25
RRULE:FREQ=WEEKLY;INTERVAL=2;UNTIL=20270228T235959Z
END:VEVENT
BEGIN:VEVENT
SUMMARY:Architektura Komputerów - Wykład
DTSTART:20261229T081500Z
DTEND:20261229T095500Z
RRULE:FREQ=WEEKLY
END:VEVENT
END:VCALENDAR
"""

    imp = c.post("/api/pwr/import-ics", json={"ics_content": sample_ics, "visibility": "private"}, headers=dev_h)
    assert imp.status_code == 200
    assert imp.json()["imported"] == 2
    assert imp.json()["skipped_duplicates"] == 0

    # Re-importing the same .ics skips duplicates cleanly
    imp2 = c.post("/api/pwr/import-ics", json={"ics_content": sample_ics, "visibility": "private"}, headers=dev_h)
    assert imp2.status_code == 200
    assert imp2.json()["imported"] == 0
    assert imp2.json()["skipped_duplicates"] == 2

    # Imported biweekly class appears in Calendar with recurrence=biweekly
    evs = c.get("/api/calendar/events?start=2026-12-28&end=2027-01-20", headers=dev_h).json()
    so_labs = [e for e in evs if "Systemy Operacyjne" in e["title"]]
    assert len(so_labs) >= 2
    assert so_labs[0]["recurrence"] == "biweekly"


def test_pwr_academic_calendar_parser(tokens_and_client, monkeypatch):
    from app.routers import pwr as pwr_router
    from app.services.pwr_calendar import parse_pwr_academic_html

    sample_html = """
    <html><body>
      <h2>Semestr zimowy 2026/2027</h2>
      <p>Semestr zimowy rozpoczyna się 1 X 2026 r., a kończy 28 II 2027 r.</p>
      <p>Zajęcia zorganizowane rozpoczynają się 1 X 2026 r. i kończą 29 I 2027 r.</p>
      <p>Ferie świąteczne trwają od 23 XII 2026 r. do 1 I 2027 r.</p>
      <p>Sesja egzaminacyjna obejmuje okres od 1 II do 14 II 2027 r.</p>
      <p>Przerwa międzysemestralna trwa od 15 II do 28 II 2027 r.</p>
      <p>2 października 2026 r. – Inauguracja roku akademickiego (dzień wolny od zajęć)</p>
      <p>6 I 2027 r. – Trzech Króli</p>
      <p>Zajęcia w dniach od 25 I do 29 I 2027 r. odbywają się w cyklu mieszanym.</p>
      <p>10 XI 2026 r. (wtorek) – zajęcia jak w piętek nieparzysty</p>
      <p>29 I 2027 r. (piątek) – zajęcia jak w poniedziałek parzysty</p>
      <h2>Semestr letni 2026/2027</h2>
      <p>Semestr letni rozpoczyna się 1 III 2027 r., a kończy 30 IX 2027 r.</p>
      <p>Zajęcia zorganizowane rozpoczynają się 1 III 2027 r. i kończą 25 VI 2027 r.</p>
    </body></html>
    """

    parsed = parse_pwr_academic_html(sample_html)
    assert len(parsed["semesters"]) == 2
    assert parsed["semesters"][0]["classes_start"] == "2026-10-01"
    assert parsed["semesters"][1]["classes_start"] == "2027-03-01"
    assert len(parsed["days_off"]) >= 4
    assert len(parsed["mixed_weeks"]) == 1
    assert parsed["mixed_weeks"][0]["start_date"] == "2027-01-25"
    assert len(parsed["swaps"]) == 2
    assert parsed["swaps"][0]["date"] == "2026-11-10"
    assert parsed["swaps"][0]["target_weekday"] == 4  # Friday (handles PWr's "piętek" typo)
    assert parsed["swaps"][0]["target_parity"] == "TN"
    assert parsed["swaps"][1]["target_weekday"] == 0  # Monday
    assert parsed["swaps"][1]["target_parity"] == "TP"

    async def _fake_fetch(_url: str):
        return parsed

    monkeypatch.setattr(pwr_router, "fetch_pwr_academic_calendar", _fake_fetch)

    c, dev_h, _ = tokens_and_client
    before = c.get("/api/pwr/academic-calendar", headers=dev_h)
    assert before.status_code == 200
    assert before.json() is None

    synced = c.post("/api/pwr/academic-calendar/sync", json={}, headers=dev_h)
    assert synced.status_code == 200
    body = synced.json()
    assert "pwr.edu.pl" in body["source_url"]
    assert len(body["swaps"]) == 2

    after = c.get("/api/pwr/academic-calendar", headers=dev_h)
    assert after.status_code == 200
    assert len(after.json()["semesters"]) == 2
