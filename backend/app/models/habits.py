from datetime import datetime, timezone
from typing import Any

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, JSON, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Habit(Base):
    __tablename__ = "habits"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    owner_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    list_id: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    visibility: Mapped[str] = mapped_column(String(16), default="private", nullable=False, index=True)  # private | shared

    title: Mapped[str] = mapped_column(String(180), nullable=False)
    icon: Mapped[str] = mapped_column(String(16), default="✨", nullable=False)
    color: Mapped[str] = mapped_column(String(24), default="sage", nullable=False)
    kind: Mapped[str] = mapped_column(String(16), default="boolean", nullable=False)  # boolean | counter
    target_value: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    unit: Mapped[str | None] = mapped_column(String(24), nullable=True)
    frequency_days: Mapped[int] = mapped_column(Integer, default=7, nullable=False)
    challenge_days: Mapped[int | None] = mapped_column(Integer, nullable=True)

    archived: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class HabitLog(Base):
    __tablename__ = "habit_logs"
    __table_args__ = (UniqueConstraint("habit_id", "user_id", "log_date", name="uq_habit_user_date"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    habit_id: Mapped[int] = mapped_column(Integer, ForeignKey("habits.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    log_date: Mapped[str] = mapped_column(String(16), nullable=False, index=True)  # YYYY-MM-DD
    value: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class Resolution(Base):
    __tablename__ = "resolutions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    owner_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    list_id: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    visibility: Mapped[str] = mapped_column(String(16), default="shared", nullable=False, index=True)

    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    year: Mapped[int] = mapped_column(Integer, default=2027, nullable=False)
    category: Mapped[str] = mapped_column(String(48), default="Rozwój", nullable=False)
    color: Mapped[str] = mapped_column(String(24), default="lavender", nullable=False)
    progress: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    target_value: Mapped[int | None] = mapped_column(Integer, nullable=True)
    current_value: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    step_value: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    unit: Mapped[str | None] = mapped_column(String(24), nullable=True)
    milestones: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    completed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class PwrItem(Base):
    __tablename__ = "pwr_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    owner_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    visibility: Mapped[str] = mapped_column(String(16), default="private", nullable=False, index=True)

    title: Mapped[str] = mapped_column(String(200), nullable=False)
    course: Mapped[str] = mapped_column(String(120), default="PWr", nullable=False)
    kind: Mapped[str] = mapped_column(String(24), default="exam", nullable=False)  # exam | colloquium | lab | project
    due_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    location: Mapped[str | None] = mapped_column(String(120), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    color: Mapped[str] = mapped_column(String(24), default="sky", nullable=False)
    completed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class PwrAcademicCalendar(Base):
    """Synced official PWr academic calendar (semesters, holidays, day swaps, mixed weeks)."""

    __tablename__ = "pwr_academic_calendar"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    source_url: Mapped[str] = mapped_column(
        String(500),
        default="https://pwr.edu.pl/studenci/kalendarz-akademicki",
        nullable=False,
    )
    semesters: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    days_off: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    swaps: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    mixed_weeks: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    fetched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
