from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field

from app.schemas.planner import PastelColor, Visibility

HabitKind = Literal["boolean", "counter"]
PwrKind = Literal["exam", "colloquium", "lab", "project"]


class HabitCreate(BaseModel):
    title: str = Field(min_length=1, max_length=180)
    icon: str = "✨"
    color: PastelColor = "sage"
    visibility: Visibility = "private"
    kind: HabitKind = "boolean"
    target_value: int = Field(default=1, ge=1, le=10000)
    unit: str | None = None
    frequency_days: int = Field(default=7, ge=1, le=7)
    challenge_days: int | None = Field(default=None, ge=1, le=365)
    list_id: int | None = None


class HabitUpdate(BaseModel):
    title: str | None = None
    icon: str | None = None
    color: PastelColor | None = None
    visibility: Visibility | None = None
    kind: HabitKind | None = None
    target_value: int | None = Field(default=None, ge=1, le=10000)
    unit: str | None = None
    frequency_days: int | None = Field(default=None, ge=1, le=7)
    challenge_days: int | None = Field(default=None, ge=1, le=365)
    archived: bool | None = None


class HabitLogIn(BaseModel):
    log_date: str  # YYYY-MM-DD
    value: int | None = Field(default=None, ge=0, le=10000)
    delta: int | None = None


class HabitOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    owner_id: int
    list_id: int | None = None
    visibility: str
    title: str
    icon: str
    color: str
    kind: str
    target_value: int
    unit: str | None
    frequency_days: int
    challenge_days: int | None
    archived: bool
    my_week: dict[str, int] = {}
    partner_week: dict[str, int] = {}
    my_streak: int = 0
    partner_streak: int = 0
    my_total_days: int = 0
    partner_total_days: int = 0


class DailyStatPoint(BaseModel):
    date: str
    completed: int
    total: int
    pct: int


class HabitStatsOut(BaseModel):
    days: list[DailyStatPoint]
    weekly_pct: int
    best_streak: int
    total_checkins: int
    shared_challenges_count: int


class MilestoneItem(BaseModel):
    id: str
    title: str
    done: bool = False


class ResolutionCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str | None = None
    year: int = 2027
    category: str = "Rozwój"
    color: PastelColor = "lavender"
    visibility: Visibility = "shared"
    progress: int = Field(default=0, ge=0, le=100)
    target_value: int | None = Field(default=None, ge=1)
    current_value: int = Field(default=0, ge=0)
    step_value: int = Field(default=1, ge=1)
    unit: str | None = None
    list_id: int | None = None
    milestones: list[MilestoneItem] = []


class ResolutionUpdate(BaseModel):
    title: str | None = None
    description: str | None = None
    year: int | None = None
    category: str | None = None
    color: PastelColor | None = None
    visibility: Visibility | None = None
    progress: int | None = Field(default=None, ge=0, le=100)
    target_value: int | None = Field(default=None, ge=1)
    current_value: int | None = Field(default=None, ge=0)
    step_value: int | None = Field(default=None, ge=1)
    unit: str | None = None
    milestones: list[MilestoneItem] | None = None
    completed: bool | None = None


class ResolutionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    owner_id: int
    list_id: int | None = None
    visibility: str
    title: str
    description: str | None
    year: int
    category: str
    color: str
    progress: int
    target_value: int | None = None
    current_value: int = 0
    step_value: int = 1
    unit: str | None = None
    milestones: list[MilestoneItem]
    completed: bool
    created_at: datetime


class PwrItemCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    course: str = "PWr"
    kind: PwrKind = "exam"
    due_at: datetime
    location: str | None = None
    notes: str | None = None
    color: PastelColor = "sky"
    visibility: Visibility = "private"


class PwrItemUpdate(BaseModel):
    title: str | None = None
    course: str | None = None
    kind: PwrKind | None = None
    due_at: datetime | None = None
    location: str | None = None
    notes: str | None = None
    color: PastelColor | None = None
    visibility: Visibility | None = None
    completed: bool | None = None


class PwrItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    owner_id: int
    visibility: str
    title: str
    course: str
    kind: str
    due_at: datetime
    location: str | None
    notes: str | None
    color: str
    completed: bool
    days_left: int = 0


class IcsImportRequest(BaseModel):
    ics_content: str = Field(min_length=10)
    visibility: Visibility = "private"
    color: PastelColor = "sage"


class IcsUrlImportRequest(BaseModel):
    url: str = Field(min_length=10, max_length=1000)
    visibility: Visibility = "private"
    color: PastelColor = "sage"


class IcsImportResult(BaseModel):
    imported: int
    skipped_duplicates: int
    sample_titles: list[str]


class PwrAcademicSyncIn(BaseModel):
    url: str = "https://pwr.edu.pl/studenci/kalendarz-akademicki"


class PwrAcademicCalendarOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    source_url: str
    semesters: list[dict]
    days_off: list[dict]
    swaps: list[dict]
    mixed_weeks: list[dict]
    fetched_at: datetime
