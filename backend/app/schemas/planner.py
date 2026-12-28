from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field


Visibility = Literal["private", "shared"]
Priority = Literal["low", "medium", "high"]
PastelColor = Literal["butter", "blush", "sage", "lavender", "sky", "peach"]
EventCategory = Literal["event", "birthday", "deadline", "date", "pwr"]
RecurrenceType = Literal["none", "daily", "weekly", "biweekly", "monthly", "yearly"]


class SubtaskItem(BaseModel):
    id: str
    title: str
    done: bool = False


class TaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    notes: str | None = None
    list_name: str = "Codzienne"
    visibility: Visibility = "shared"
    due_date: str | None = None
    priority: Priority = "medium"
    color: PastelColor = "butter"
    assigned_to_id: int | None = None
    subtasks: list[SubtaskItem] = []


class TaskUpdate(BaseModel):
    title: str | None = None
    notes: str | None = None
    list_name: str | None = None
    visibility: Visibility | None = None
    due_date: str | None = None
    priority: Priority | None = None
    color: PastelColor | None = None
    assigned_to_id: int | None = None
    subtasks: list[SubtaskItem] | None = None
    completed: bool | None = None
    position: int | None = None


class TaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    owner_id: int
    assigned_to_id: int | None
    title: str
    notes: str | None
    list_name: str
    visibility: str
    due_date: str | None
    priority: str
    color: str
    subtasks: list[SubtaskItem]
    completed: bool
    completed_at: datetime | None
    position: int
    version: int
    created_at: datetime
    updated_at: datetime


class GroceryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=180)
    quantity: float = Field(default=1.0, gt=0)
    unit: str = "szt."
    category: str = "Inne"
    visibility: Visibility = "shared"
    notes: str | None = None
    list_id: int | None = None


class GroceryUpdate(BaseModel):
    name: str | None = None
    quantity: float | None = Field(default=None, gt=0)
    unit: str | None = None
    category: str | None = None
    visibility: Visibility | None = None
    notes: str | None = None
    checked: bool | None = None


class GroceryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    owner_id: int
    list_id: int | None = None
    visibility: str
    name: str
    quantity: float
    unit: str
    category: str
    notes: str | None
    checked: bool
    checked_by_id: int | None
    version: int
    created_at: datetime
    updated_at: datetime


class EventCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str | None = None
    location: str | None = None
    visibility: Visibility = "shared"
    category: EventCategory = "event"
    color: PastelColor = "sky"
    start_at: datetime
    end_at: datetime
    all_day: bool = False
    recurrence: RecurrenceType = "none"
    recurrence_until: str | None = None
    reminder_minutes: int | None = None


class EventUpdate(BaseModel):
    title: str | None = None
    description: str | None = None
    location: str | None = None
    visibility: Visibility | None = None
    category: EventCategory | None = None
    color: PastelColor | None = None
    start_at: datetime | None = None
    end_at: datetime | None = None
    all_day: bool | None = None
    recurrence: RecurrenceType | None = None
    recurrence_until: str | None = None
    reminder_minutes: int | None = None


class EventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    owner_id: int
    visibility: str
    title: str
    description: str | None
    location: str | None
    category: str
    color: str
    start_at: datetime
    end_at: datetime
    all_day: bool
    recurrence: str
    recurrence_until: str | None
    reminder_minutes: int | None
    version: int
    occurrence_date: str | None = None


class FreeSlotOut(BaseModel):
    start_time: str  # HH:MM
    end_time: str    # HH:MM
    duration_minutes: int
