from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.database import get_db
from app.models.user import CoupleSettings, KissEvent, User
from app.schemas.auth import (
    CoupleSettingsOut,
    CoupleSettingsUpdate,
    KissEventOut,
    LoginRequest,
    LoginResponse,
    MeResponse,
    ProfileUpdate,
    UserPublic,
)
from app.services.auth import create_access_token, get_current_user, verify_password
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/api/auth", tags=["auth"])
settings = get_settings()


async def _build_me_response(user: User, db: AsyncSession) -> MeResponse:
    partner = (
        await db.execute(select(User).where(User.id != user.id).limit(1))
    ).scalar_one_or_none()
    couple = (
        await db.execute(select(CoupleSettings).where(CoupleSettings.id == 1))
    ).scalar_one_or_none()
    if not couple:
        couple = CoupleSettings(id=1)

    pending_event = (
        await db.execute(
            select(KissEvent)
            .where(KissEvent.status == "pending")
            .order_by(desc(KissEvent.created_at))
            .limit(1)
        )
    ).scalar_one_or_none()

    return MeResponse(
        user=UserPublic.model_validate(user),
        partner=UserPublic.model_validate(partner) if partner else None,
        couple=CoupleSettingsOut.model_validate(couple),
        online_user_ids=ws_manager.online_user_ids,
        pending_kiss_event=KissEventOut.model_validate(pending_event) if pending_event else None,
    )


@router.post("/login", response_model=LoginResponse)
async def login(
    payload: LoginRequest,
    response: Response,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> LoginResponse:
    username = payload.username.strip().lower()
    user = (await db.execute(select(User).where(User.username == username))).scalar_one_or_none()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Nieprawidłowy login lub hasło.",
        )

    token = create_access_token(user.id, user.role)
    response.set_cookie(
        key=settings.cookie_name,
        value=token,
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
        max_age=settings.access_token_expire_days * 86400,
        path="/",
    )
    me = await _build_me_response(user, db)
    return LoginResponse(access_token=token, me=me)


@router.post("/logout")
async def logout(response: Response) -> dict[str, bool]:
    response.delete_cookie(key=settings.cookie_name, path="/")
    return {"ok": True}


@router.get("/me", response_model=MeResponse)
async def get_me(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> MeResponse:
    return await _build_me_response(current_user, db)


@router.patch("/profile", response_model=UserPublic)
async def update_profile(
    payload: ProfileUpdate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> UserPublic:
    if payload.display_name is not None and payload.display_name.strip():
        current_user.display_name = payload.display_name.strip()[:120]
    if payload.avatar_emoji is not None and payload.avatar_emoji.strip():
        current_user.avatar_emoji = payload.avatar_emoji.strip()[:16]
    if payload.accent_color is not None and payload.accent_color.strip():
        current_user.accent_color = payload.accent_color.strip()[:32]

    await db.commit()
    await db.refresh(current_user)
    out = UserPublic.model_validate(current_user)
    await ws_manager.broadcast({"type": "profile.updated", "payload": out.model_dump()})
    return out


@router.patch("/couple", response_model=CoupleSettingsOut)
async def update_couple_settings(
    payload: CoupleSettingsUpdate,
    _current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> CoupleSettingsOut:
    couple = (
        await db.execute(select(CoupleSettings).where(CoupleSettings.id == 1))
    ).scalar_one_or_none()
    if not couple:
        couple = CoupleSettings(id=1)
        db.add(couple)

    if payload.couple_name is not None and payload.couple_name.strip():
        couple.couple_name = payload.couple_name.strip()[:120]
    if payload.relationship_start_date is not None:
        couple.relationship_start_date = payload.relationship_start_date.strip()
    if payload.pwr_semester_start is not None:
        couple.pwr_semester_start = payload.pwr_semester_start.strip()
    if payload.pwr_odd_week_first is not None:
        couple.pwr_odd_week_first = payload.pwr_odd_week_first

    await db.commit()
    await db.refresh(couple)
    out = CoupleSettingsOut.model_validate(couple)
    await ws_manager.broadcast({"type": "couple.updated", "payload": out.model_dump()})
    return out
