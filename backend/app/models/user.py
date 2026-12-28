from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    username: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    role: Mapped[str] = mapped_column(String(20), nullable=False)  # "developer" | "partner"
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    avatar_emoji: Mapped[str] = mapped_column(String(16), default="🐻")
    accent_color: Mapped[str] = mapped_column(String(32), default="blush")

    # Paywall 1 buziaka state (persisted permanently in DB)
    premium_unlocked: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    kiss_payment_status: Mapped[str] = mapped_column(String(24), default="none", nullable=False)
    kiss_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class CoupleSettings(Base):
    __tablename__ = "couple_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    couple_name: Mapped[str] = mapped_column(String(120), default="TwoDo")
    relationship_start_date: Mapped[str] = mapped_column(String(32), default="2024-01-01")
    pwr_semester_start: Mapped[str] = mapped_column(String(32), default="2026-10-01")
    pwr_odd_week_first: Mapped[bool] = mapped_column(Boolean, default=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class KissEvent(Base):
    __tablename__ = "kiss_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    requester_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False)
    kind: Mapped[str] = mapped_column(String(24), default="paywall", nullable=False)  # "paywall" | "support"
    status: Mapped[str] = mapped_column(String(24), default="pending", nullable=False)  # "pending" | "approved" | "cancelled"
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
