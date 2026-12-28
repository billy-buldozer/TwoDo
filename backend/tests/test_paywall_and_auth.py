import os
import tempfile
import pytest
from fastapi.testclient import TestClient

# Use an isolated SQLite DB for tests
_tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_tmp_db.close()
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{_tmp_db.name}"

from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c
    try:
        os.unlink(_tmp_db.name)
    except OSError:
        pass


def test_health(client: TestClient):
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_full_kiss_paywall_and_websocket_flow(client: TestClient):
    # 1. Partner logs in -> starts locked
    p_login = client.post("/api/auth/login", json={"username": "partnerka", "password": "twodo123"})
    assert p_login.status_code == 200
    p_token = p_login.json()["access_token"]
    assert p_login.json()["me"]["user"]["premium_unlocked"] is False
    assert p_login.json()["me"]["user"]["kiss_payment_status"] == "none"

    # 2. Developer logs in -> starts unlocked
    d_login = client.post("/api/auth/login", json={"username": "antoni", "password": "twodo123"})
    assert d_login.status_code == 200
    d_token = d_login.json()["access_token"]
    assert d_login.json()["me"]["user"]["premium_unlocked"] is True

    # 3. Connect both over WebSocket and run real-time One-Kiss Paywall flow
    with (
        client.websocket_connect(f"/ws/sync?token={d_token}") as ws_dev,
        client.websocket_connect(f"/ws/sync?token={p_token}") as ws_partner,
    ):
        # Drain initial presence broadcasts
        assert ws_dev.receive_json()["type"] == "presence.updated"
        assert ws_dev.receive_json()["type"] == "presence.updated"
        assert ws_partner.receive_json()["type"] == "presence.updated"

        # Partner clicks "Przejdź do płatności"
        req_res = client.post(
            "/api/paywall/request",
            json={"kind": "paywall"},
            headers={"Authorization": f"Bearer {p_token}"},
        )
        assert req_res.status_code == 200
        event_id = req_res.json()["id"]
        assert req_res.json()["status"] == "pending"

        # Both receive kiss.requested over WebSocket
        dev_msg = ws_dev.receive_json()
        partner_msg = ws_partner.receive_json()
        assert dev_msg["type"] == "kiss.requested"
        assert dev_msg["payload"]["event"]["id"] == event_id
        assert partner_msg["type"] == "kiss.requested"

        # Partner cannot self-approve!
        forbid = client.post(
            f"/api/paywall/approve/{event_id}",
            headers={"Authorization": f"Bearer {p_token}"},
        )
        assert forbid.status_code == 403

        # Developer approves "Otrzymano buziaka"
        approve_res = client.post(
            f"/api/paywall/approve/{event_id}",
            headers={"Authorization": f"Bearer {d_token}"},
        )
        assert approve_res.status_code == 200
        assert approve_res.json()["premium_unlocked"] is True
        assert approve_res.json()["kiss_count"] == 1

        # Partner receives instant kiss.approved WebSocket push
        dev_approved = ws_dev.receive_json()
        partner_approved = ws_partner.receive_json()
        assert dev_approved["type"] == "kiss.approved"
        assert partner_approved["type"] == "kiss.approved"
        assert partner_approved["payload"]["premium_unlocked"] is True

    # 4. Persisted permanently in DB on subsequent /me calls
    me_after = client.get("/api/auth/me", headers={"Authorization": f"Bearer {p_token}"})
    assert me_after.status_code == 200
    assert me_after.json()["user"]["premium_unlocked"] is True
    assert me_after.json()["user"]["kiss_count"] == 1
