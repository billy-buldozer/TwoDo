from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, ConfigDict, Field

Visibility = Literal["private", "shared"]
BookStatus = Literal["to_read", "reading", "finished", "on_hold"]
MediaType = Literal["movie", "tv"]
WatchStatus = Literal["up_next", "watching", "finished"]
GiftTheme = Literal["purple", "pink", "christmas", "blue"]


# ─── BOOKS ────────────────────────────────────────────────────────
class BookCreate(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    author: str = ""
    genre: str = "Literatura piękna"
    status: BookStatus = "to_read"
    spine_color: str = "blue"
    rating: int | None = Field(default=None, ge=1, le=5)
    links: list[str] = []
    notes: str | None = None
    visibility: Visibility = "shared"
    list_id: int | None = None


class BookUpdate(BaseModel):
    title: str | None = None
    author: str | None = None
    genre: str | None = None
    status: BookStatus | None = None
    spine_color: str | None = None
    rating: int | None = Field(default=None, ge=1, le=5)
    links: list[str] | None = None
    notes: str | None = None
    visibility: Visibility | None = None


class BookOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    owner_id: int
    list_id: int | None = None
    visibility: str
    title: str
    author: str
    genre: str
    status: str
    spine_color: str
    rating: int | None
    links: list[str]
    notes: str | None
    created_at: datetime


# ─── WATCHLIST ────────────────────────────────────────────────────
class WatchCreate(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    media_type: MediaType = "movie"
    genre: str = "Dramat"
    status: WatchStatus = "up_next"
    total_seasons: int = Field(default=1, ge=1, le=40)
    watched_seasons: list[int] = []
    rating: int | None = Field(default=None, ge=1, le=5)
    notes: str | None = None
    visibility: Visibility = "shared"
    list_id: int | None = None


class WatchUpdate(BaseModel):
    title: str | None = None
    media_type: MediaType | None = None
    genre: str | None = None
    status: WatchStatus | None = None
    total_seasons: int | None = Field(default=None, ge=1, le=40)
    watched_seasons: list[int] | None = None
    rating: int | None = Field(default=None, ge=1, le=5)
    notes: str | None = None
    visibility: Visibility | None = None


class WatchOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    owner_id: int
    list_id: int | None = None
    visibility: str
    title: str
    media_type: str
    genre: str
    status: str
    total_seasons: int
    watched_seasons: list[int]
    rating: int | None
    notes: str | None
    completed_at: datetime | None
    created_at: datetime


# ─── WISHLIST ─────────────────────────────────────────────────────
class WishlistCreate(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    price: float | None = Field(default=None, ge=0)
    currency: str = "zł"
    photo_url: str | None = None
    link: str | None = None
    wait_days: int = Field(default=0, ge=0, le=365)
    notes: str | None = None
    visibility: Visibility = "shared"
    list_id: int | None = None


class WishlistUpdate(BaseModel):
    title: str | None = None
    price: float | None = Field(default=None, ge=0)
    currency: str | None = None
    photo_url: str | None = None
    link: str | None = None
    wait_days: int | None = Field(default=None, ge=0, le=365)
    notes: str | None = None
    visibility: Visibility | None = None
    completed: bool | None = None


class WishlistOut(BaseModel):
    id: int
    owner_id: int
    list_id: int | None = None
    visibility: str
    title: str
    price: float | None
    currency: str
    photo_url: str | None
    link: str | None
    wait_days: int
    notes: str | None
    reserved_by_me: bool
    reserved_by_partner_visible: bool  # Only visible to non-owners (or false for owner so surprise stays secret)
    completed: bool
    completed_at: datetime | None
    created_at: datetime


# ─── NOTES ────────────────────────────────────────────────────────
class NoteCreate(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    content: str = ""
    pinned: bool = False
    drawing_data: str | None = None
    visibility: Visibility = "shared"
    list_id: int | None = None


class NoteUpdate(BaseModel):
    title: str | None = None
    content: str | None = None
    pinned: bool | None = None
    drawing_data: str | None = None
    visibility: Visibility | None = None


class NoteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    owner_id: int
    list_id: int | None = None
    visibility: str
    title: str
    content: str
    pinned: bool
    drawing_data: str | None
    created_at: datetime
    updated_at: datetime


# ─── JOURNAL (STRICTLY PRIVATE) ───────────────────────────────────
class JournalUpsert(BaseModel):
    entry_date: str  # YYYY-MM-DD
    title: str = ""
    content: str = ""
    mood: str = "😊"
    drawing_data: str | None = None


class JournalOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    owner_id: int
    entry_date: str
    title: str
    content: str
    mood: str
    drawing_data: str | None
    created_at: datetime
    updated_at: datetime


# ─── QUESTIONS ────────────────────────────────────────────────────
class QuestionCreate(BaseModel):
    prompt: str = Field(min_length=1, max_length=360)
    category: str = "Dla nas"
    visibility: Visibility = "shared"
    list_id: int | None = None


class QuestionAnswerInput(BaseModel):
    text: str


class QuestionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    owner_id: int
    list_id: int | None = None
    visibility: str
    prompt: str
    category: str
    answers: dict[str, Any]
    position: int
    created_at: datetime


# ─── GIFT CALENDAR ────────────────────────────────────────────────
class GiftDoorItem(BaseModel):
    day: int
    title: str = ""
    note: str = ""
    photo_url: str | None = None
    style: str = "pink"  # pink | purple | yellow | teal | confetti | cupcakes | balloons | hearts | giftwrap | airmail
    opened_at: str | None = None


class GiftCalendarCreate(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    subtitle: str = "ODLICZANIE DLA CIEBIE"
    from_name: str = ""
    theme: GiftTheme = "purple"
    start_date: str
    total_days: int = Field(default=12, ge=1, le=31)
    doors: list[GiftDoorItem] | None = None
    visibility: Visibility = "shared"
    list_id: int | None = None


class GiftCalendarUpdate(BaseModel):
    title: str | None = None
    subtitle: str | None = None
    from_name: str | None = None
    theme: GiftTheme | None = None
    start_date: str | None = None
    doors: list[GiftDoorItem] | None = None


class GiftCalendarOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    owner_id: int
    list_id: int | None = None
    visibility: str
    title: str
    subtitle: str
    from_name: str
    theme: str
    start_date: str
    total_days: int
    doors: list[GiftDoorItem]
    created_at: datetime
