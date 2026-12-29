import asyncio
import base64
import json
import logging

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.couple_extras import PushSubscription, VapidConfig
from app.models.user import User

logger = logging.getLogger(__name__)


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


async def get_or_create_vapid(db: AsyncSession) -> VapidConfig:
    cfg = await db.get(VapidConfig, 1)
    if cfg:
        return cfg

    private_key = ec.generate_private_key(ec.SECP256R1())
    pub_bytes = private_key.public_key().public_bytes(
        encoding=serialization.Encoding.X962,
        format=serialization.PublicFormat.UncompressedPoint,
    )
    priv_pem = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    ).decode("utf-8")

    cfg = VapidConfig(id=1, public_key=_b64url(pub_bytes), private_key_pem=priv_pem)
    db.add(cfg)
    await db.commit()
    await db.refresh(cfg)
    return cfg


async def send_push_to_user_detailed(
    db: AsyncSession,
    user_id: int,
    title: str,
    body: str,
    url: str = "/",
) -> tuple[int, int, list[str]]:
    """Send Web Push notification to all subscribed devices of a given user. Returns (sent, total, errors)."""
    try:
        from py_vapid import Vapid
        from pywebpush import WebPushException, webpush
    except ImportError:
        logger.warning("pywebpush not installed; skipping push notification")
        return 0, 0, ["pywebpush nie jest zainstalowany na serwerze."]

    subs = (
        await db.execute(select(PushSubscription).where(PushSubscription.user_id == user_id))
    ).scalars().all()
    if not subs:
        return 0, 0, []

    vapid = await get_or_create_vapid(db)
    # pywebpush's Vapid.from_string fails on PKCS8 PEM ("-----BEGIN PRIVATE KEY-----");
    # Vapid.from_pem loads PKCS8 & EC PEM cleanly and passes directly as a Vapid instance.
    vapid_key = Vapid.from_pem(vapid.private_key_pem.encode("utf-8"))

    payload = json.dumps({"title": title, "body": body, "url": url})
    sent = 0
    stale_ids: list[int] = []
    errors: list[str] = []

    for sub in subs:
        try:
            await asyncio.to_thread(
                webpush,
                subscription_info={
                    "endpoint": sub.endpoint,
                    "keys": {"p256dh": sub.p256dh, "auth": sub.auth},
                },
                data=payload,
                vapid_private_key=vapid_key,
                vapid_claims={"sub": "mailto:twodo@twodo.app"},
                headers={"Urgency": "high"},
                ttl=3600,
                timeout=15,
            )
            sent += 1
        except WebPushException as exc:
            status_code = getattr(getattr(exc, "response", None), "status_code", None)
            if status_code in (404, 410):
                stale_ids.append(sub.id)
                errors.append("Subskrypcja wygasła — kliknij ponownie „Uprawnienia powiadomień”.")
            else:
                logger.warning("WebPush failed for sub %s: %s", sub.id, exc)
                errors.append(f"Błąd wysyłki (HTTP {status_code or '?'})")
        except Exception as exc:
            logger.warning("WebPush unexpected error: %s", exc)
            errors.append(str(exc)[:180])

    if stale_ids:
        for sid in stale_ids:
            obj = await db.get(PushSubscription, sid)
            if obj:
                await db.delete(obj)
        await db.commit()

    return sent, len(subs), errors


async def send_push_to_user(
    db: AsyncSession,
    user_id: int,
    title: str,
    body: str,
    url: str = "/",
) -> int:
    """Send Web Push notification to all subscribed devices of a given user. Returns count sent."""
    sent, _, _ = await send_push_to_user_detailed(db, user_id, title, body, url=url)
    return sent


async def notify_partner_push(
    db: AsyncSession,
    actor: User,
    title: str,
    body: str,
    url: str = "/",
) -> int:
    """Send a Web Push notification to the other account (partner), if one exists."""
    partner = (await db.execute(select(User).where(User.id != actor.id).limit(1))).scalar_one_or_none()
    if not partner:
        return 0
    return await send_push_to_user(db, partner.id, title=title, body=body, url=url)
