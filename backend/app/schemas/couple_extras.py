from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field

Visibility = Literal["private", "shared"]
DateKind = Literal["date", "place", "bucket"]
DateBudget = Literal["free", "€", "€€", "€€€"]
SplitMode = Literal["half", "personal", "full_other"]


# ─── DATES & BUCKET LIST ──────────────────────────────────────────
class DateIdeaCreate(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    kind: DateKind = "date"
    budget: DateBudget = "€"
    location: str | None = None
    notes: str | None = None
    visibility: Visibility = "shared"
    list_id: int | None = None


class DateIdeaUpdate(BaseModel):
    title: str | None = None
    kind: DateKind | None = None
    budget: DateBudget | None = None
    location: str | None = None
    notes: str | None = None
    completed: bool | None = None


class DateIdeaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    owner_id: int
    list_id: int | None = None
    visibility: str
    title: str
    kind: str
    budget: str
    location: str | None
    notes: str | None
    completed: bool
    completed_at: datetime | None
    created_at: datetime


# ─── BUDGET & EXPENSES ────────────────────────────────────────────
class ExpenseCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    amount: float = Field(gt=0)
    currency: str = "zł"
    category: str = "Jedzenie"
    split_mode: SplitMode = "half"
    expense_date: str  # YYYY-MM-DD
    paid_by_id: int | None = None
    notes: str | None = None
    visibility: Visibility = "shared"
    list_id: int | None = None


class ExpenseUpdate(BaseModel):
    title: str | None = None
    amount: float | None = Field(default=None, gt=0)
    category: str | None = None
    split_mode: SplitMode | None = None
    expense_date: str | None = None
    settled: bool | None = None
    notes: str | None = None


class ExpenseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    owner_id: int
    paid_by_id: int
    list_id: int | None = None
    visibility: str
    title: str
    amount: float
    currency: str
    category: str
    split_mode: str
    expense_date: str
    settled: bool
    notes: str | None
    created_at: datetime


# ─── COUPLE MILESTONES ────────────────────────────────────────────
class MilestoneCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    emoji: str = "💕"
    milestone_date: str  # YYYY-MM-DD
    recurring_yearly: bool = True
    notes: str | None = None
    list_id: int | None = None


class MilestoneOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    owner_id: int
    list_id: int | None = None
    title: str
    emoji: str
    milestone_date: str
    recurring_yearly: bool
    notes: str | None
    created_at: datetime


# ─── WEB PUSH ─────────────────────────────────────────────────────
class PushSubscribeIn(BaseModel):
    endpoint: str
    p256dh: str
    auth: str
    user_agent: str | None = None
