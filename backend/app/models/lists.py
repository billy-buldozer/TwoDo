from datetime import datetime, timezone
from typing import Any

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, JSON, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class UserList(Base):
    """A user-created list instance based on one of the Planaway templates."""

    __tablename__ = "user_lists"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    owner_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    visibility: Mapped[str] = mapped_column(String(16), default="shared", nullable=False, index=True)

    # daily_tasks | checklist | events | habits | resolutions | notes | journal | questions | gift_calendar | groceries | wishlist | watchlist | books | pwr
    kind: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(140), nullable=False)
    icon: Mapped[str] = mapped_column(String(40), default="check", nullable=False)
    color: Mapped[str] = mapped_column(String(24), default="app", nullable=False)  # "app" or "#RRGGBB"
    settings: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    position: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class UserPreferences(Base):
    """Per-user Planaway appearance, theme, home layout, calendar, and notification preferences."""

    __tablename__ = "user_preferences"

    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), primary_key=True)
    theme_color: Mapped[str] = mapped_column(String(24), default="#3B6EF6", nullable=False)
    custom_colors: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    appearance: Mapped[str] = mapped_column(String(16), default="light", nullable=False)  # light | tinted | dark
    home_layout: Mapped[str] = mapped_column(String(16), default="list", nullable=False)  # list | grid
    week_starts_on: Mapped[str] = mapped_column(String(16), default="monday", nullable=False)  # monday | sunday
    use_24h: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    daily_summary_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    daily_summary_time: Mapped[str] = mapped_column(String(8), default="08:30", nullable=False)
    usos_ics_url: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
