from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, ConfigDict, Field

Visibility = Literal["private", "shared"]
ListKind = Literal[
    "daily_tasks",
    "checklist",
    "events",
    "habits",
    "resolutions",
    "notes",
    "journal",
    "questions",
    "gift_calendar",
    "groceries",
    "wishlist",
    "watchlist",
    "books",
    "pwr",
    "dates",
    "budget",
    "couple",
    "challenges",
]


class UserListCreate(BaseModel):
    kind: ListKind
    name: str = Field(min_length=1, max_length=140)
    icon: str = "check"
    color: str = "app"
    visibility: Visibility = "shared"
    settings: dict[str, Any] = {}


class UserListUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=140)
    icon: str | None = None
    color: str | None = None
    visibility: Visibility | None = None
    settings: dict[str, Any] | None = None
    position: int | None = None


class UserListReorder(BaseModel):
    ordered_ids: list[int]


class UserListOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    owner_id: int
    visibility: str
    kind: str
    name: str
    icon: str
    color: str
    settings: dict[str, Any]
    position: int
    created_at: datetime


class UserPreferencesOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    user_id: int
    theme_color: str
    custom_colors: list[str]
    appearance: str
    home_layout: str
    week_starts_on: str
    use_24h: bool
    daily_summary_enabled: bool
    daily_summary_time: str
    usos_ics_url: str | None = None


class UserPreferencesUpdate(BaseModel):
    theme_color: str | None = None
    custom_colors: list[str] | None = None
    appearance: Literal["light", "tinted", "dark"] | None = None
    home_layout: Literal["list", "grid"] | None = None
    week_starts_on: Literal["monday", "sunday"] | None = None
    use_24h: bool | None = None
    daily_summary_enabled: bool | None = None
    daily_summary_time: str | None = None
    usos_ics_url: str | None = None
