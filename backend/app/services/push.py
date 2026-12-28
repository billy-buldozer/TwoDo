import base64
import json
import logging

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.couple_extras import PushSubscription, VapidConfig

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


async def send_push_to_user(
    db: AsyncSession,
    user_id: int,
    title: str,
    body: str,
    url: str = "/",
) -> int:
    """Send Web Push notification to all subscribed devices of a given user. Returns count sent."""
    try:
        from pywebpush import WebPushException, webpush
    except ImportError:
        logger.warning("pywebpush not installed; skipping push notification")
        return 0

    subs = (
        await db.execute(select(PushSubscription).where(PushSubscription.user_id == user_id))
    ).scalars().all()
    if not subs:
        return 0

    vapid = await get_or_create_vapid(db)
    payload = json.dumps({"title": title, "body": body, "url": url})
    sent = 0
    stale_ids: list[int] = []

    for sub in subs:
        try:
            webpush(
                subscription_info={
                    "endpoint": sub.endpoint,
                    "keys": {"p256dh": sub.p256dh, "auth": sub.auth},
                },
                data=payload,
                vapid_private_key=vapid.private_key_pem,
                vapid_claims={"sub": "mailto:twodo@local.app"},
                ttl=3600,
            )
            sent += 1
        except WebPushException as exc:
            status_code = getattr(getattr(exc, "response", None), "status_code", None)
            if status_code in (404, 410):
                stale_ids.append(sub.id)
            else:
                logger.warning("WebPush failed for sub %s: %s", sub.id, exc)
        except Exception as exc:
            logger.warning("WebPush unexpected error: %s", exc)

    if stale_ids:
        for sid in stale_ids:
            obj = await db.get(PushSubscription, sid)
            if obj:
                await db.delete(obj)
        await db.commit()

    return sent
