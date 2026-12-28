from datetime import datetime
from pydantic import BaseModel, ConfigDict


class LoginRequest(BaseModel):
    username: str
    password: str


class UserPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    display_name: str
    role: str
    avatar_emoji: str
    accent_color: str
    premium_unlocked: bool
    kiss_payment_status: str
    kiss_count: int


class CoupleSettingsOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    couple_name: str
    relationship_start_date: str
    pwr_semester_start: str
    pwr_odd_week_first: bool


class ProfileUpdate(BaseModel):
    display_name: str | None = None
    avatar_emoji: str | None = None
    accent_color: str | None = None


class CoupleSettingsUpdate(BaseModel):
    couple_name: str | None = None
    relationship_start_date: str | None = None
    pwr_semester_start: str | None = None
    pwr_odd_week_first: bool | None = None


class KissEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    requester_id: int
    kind: str
    status: str
    note: str | None = None
    created_at: datetime
    approved_at: datetime | None = None


class KissRequestIn(BaseModel):
    kind: str = "paywall"  # "paywall" | "support"
    note: str | None = None


class PaywallStatusOut(BaseModel):
    premium_unlocked: bool
    kiss_payment_status: str
    kiss_count: int
    pending_event: KissEventOut | None = None
    partner_name: str | None = None
    history: list[KissEventOut] = []


class MeResponse(BaseModel):
    user: UserPublic
    partner: UserPublic | None = None
    couple: CoupleSettingsOut
    online_user_ids: list[int] = []
    pending_kiss_event: KissEventOut | None = None


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    me: MeResponse
