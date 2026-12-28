from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.user import KissEvent, User
from app.schemas.auth import KissEventOut, KissRequestIn, PaywallStatusOut
from app.services.auth import get_current_user
from app.services.push import send_push_to_user
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/api/paywall", tags=["paywall"])


@router.get("/status", response_model=PaywallStatusOut)
async def get_paywall_status(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> PaywallStatusOut:
    partner_user = (
        await db.execute(select(User).where(User.role == "partner").limit(1))
    ).scalar_one_or_none()
    target = partner_user or current_user

    pending_event = (
        await db.execute(
            select(KissEvent)
            .where(KissEvent.status == "pending")
            .order_by(desc(KissEvent.created_at))
            .limit(1)
        )
    ).scalar_one_or_none()

    history = (
        await db.execute(select(KissEvent).order_by(desc(KissEvent.created_at)).limit(20))
    ).scalars().all()

    return PaywallStatusOut(
        premium_unlocked=target.premium_unlocked,
        kiss_payment_status=target.kiss_payment_status,
        kiss_count=target.kiss_count,
        pending_event=KissEventOut.model_validate(pending_event) if pending_event else None,
        partner_name=target.display_name,
        history=[KissEventOut.model_validate(e) for e in history],
    )


@router.post("/request", response_model=KissEventOut)
async def request_kiss_payment(
    payload: KissRequestIn,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> KissEventOut:
    # Reuse an existing pending event of the same kind to avoid duplicates
    existing = (
        await db.execute(
            select(KissEvent)
            .where(KissEvent.status == "pending", KissEvent.requester_id == current_user.id)
            .order_by(desc(KissEvent.created_at))
            .limit(1)
        )
    ).scalar_one_or_none()

    if existing:
        event = existing
    else:
        kind = "support" if (current_user.premium_unlocked or payload.kind == "support") else "paywall"
        event = KissEvent(
            requester_id=current_user.id,
            kind=kind,
            status="pending",
            note=payload.note,
        )
        db.add(event)
        if kind == "paywall":
            current_user.kiss_payment_status = "pending"
        await db.commit()
        await db.refresh(event)

    event_out = KissEventOut.model_validate(event)
    await ws_manager.broadcast(
        {
            "type": "kiss.requested",
            "payload": {
                "event": event_out.model_dump(mode="json"),
                "requester_name": current_user.display_name,
                "requester_emoji": current_user.avatar_emoji,
            },
        }
    )
    # Send real Web Push notification to the developer's iPhone/device
    dev_user = (await db.execute(select(User).where(User.role == "developer").limit(1))).scalar_one_or_none()
    if dev_user and dev_user.id != current_user.id:
        await send_push_to_user(
            db,
            dev_user.id,
            title="TwoDo 💋 Nowy buziak!",
            body=f"{current_user.avatar_emoji} {current_user.display_name} czeka na potwierdzenie płatności buziakiem!",
        )
    return event_out


@router.post("/approve/{event_id}", response_model=PaywallStatusOut)
async def approve_kiss_payment(
    event_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> PaywallStatusOut:
    if current_user.role != "developer":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tylko deweloper może potwierdzić otrzymanie buziaka! 💋",
        )

    event = (await db.execute(select(KissEvent).where(KissEvent.id == event_id))).scalar_one_or_none()
    if not event:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Nie znaleziono transakcji.")

    requester = (await db.execute(select(User).where(User.id == event.requester_id))).scalar_one_or_none()
    if not requester:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Nie znaleziono użytkownika.")

    if event.status != "approved":
        event.status = "approved"
        event.approved_at = datetime.now(timezone.utc)
        requester.premium_unlocked = True
        requester.kiss_payment_status = "approved"
        requester.kiss_count += 1
        current_user.kiss_count += 1
        await db.commit()
        await db.refresh(event)
        await db.refresh(requester)

    event_out = KissEventOut.model_validate(event)
    await ws_manager.broadcast(
        {
            "type": "kiss.approved",
            "payload": {
                "event": event_out.model_dump(mode="json"),
                "premium_unlocked": True,
                "kiss_count": requester.kiss_count,
                "approved_by": current_user.display_name,
            },
        }
    )
    if requester.id != current_user.id:
        await send_push_to_user(
            db,
            requester.id,
            title="TwoDo 💖 Płatność potwierdzona!",
            body=f"{current_user.display_name} potwierdził buziaka! Witamy w TwoDo Premium ✨",
        )

    return await get_paywall_status(current_user, db)


@router.post("/cancel/{event_id}", response_model=PaywallStatusOut)
async def cancel_kiss_payment(
    event_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> PaywallStatusOut:
    event = (await db.execute(select(KissEvent).where(KissEvent.id == event_id))).scalar_one_or_none()
    if not event:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Nie znaleziono transakcji.")

    if event.status == "pending":
        event.status = "cancelled"
        requester = (await db.execute(select(User).where(User.id == event.requester_id))).scalar_one_or_none()
        if requester and not requester.premium_unlocked:
            requester.kiss_payment_status = "none"
        await db.commit()
        await ws_manager.broadcast(
            {
                "type": "kiss.cancelled",
                "payload": {"event_id": event_id},
            }
        )

    return await get_paywall_status(current_user, db)


@router.post("/reset", response_model=PaywallStatusOut)
async def reset_paywall_for_testing(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> PaywallStatusOut:
    """Developer-only helper to re-lock partner paywall for testing."""
    if current_user.role != "developer":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Tylko dla dewelopera.")

    partner = (await db.execute(select(User).where(User.role == "partner").limit(1))).scalar_one_or_none()
    if partner:
        partner.premium_unlocked = False
        partner.kiss_payment_status = "none"
    pending = (await db.execute(select(KissEvent).where(KissEvent.status == "pending"))).scalars().all()
    for ev in pending:
        ev.status = "cancelled"
    await db.commit()
    await ws_manager.broadcast({"type": "kiss.cancelled", "payload": {"reset": True}})
    return await get_paywall_status(current_user, db)

