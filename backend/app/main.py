import asyncio
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.config import get_settings
from app.database import AsyncSessionLocal, Base, engine
from app.models import (  # noqa: F401
    BookItem,
    CalendarEvent,
    ChallengeItem,
    CoupleMilestone,
    CoupleSettings,
    DateIdea,
    ExpenseItem,
    GiftCalendar,
    GroceryItem,
    Habit,
    HabitLog,
    JournalEntry,
    KissEvent,
    NoteItem,
    PushDeliveryLog,
    PushSubscription,
    PwrAcademicCalendar,
    PwrItem,
    QuestionItem,
    Resolution,
    TaskItem,
    User,
    UserList,
    UserPreferences,
    VapidConfig,
    WatchItem,
    WishlistItem,
)
from app.routers import auth, calendar, collections, couple_extras, groceries, habits, lists, paywall, pwr, tasks, ws
from app.services.push_scheduler import push_scheduler_loop
from app.services.seed import seed_initial_data

settings = get_settings()


from sqlalchemy import text


async def _ensure_new_columns(conn) -> None:
    """Safely add optional new columns to existing SQLite/Postgres databases without losing data."""
    alters = [
        ("grocery_items", "list_id", "INTEGER"),
        ("habits", "list_id", "INTEGER"),
        ("resolutions", "list_id", "INTEGER"),
        ("resolutions", "target_value", "INTEGER"),
        ("resolutions", "current_value", "INTEGER DEFAULT 0 NOT NULL"),
        ("resolutions", "step_value", "INTEGER DEFAULT 1 NOT NULL"),
        ("resolutions", "unit", "VARCHAR(24)"),
        ("book_items", "list_id", "INTEGER"),
        ("watch_items", "list_id", "INTEGER"),
        ("wishlist_items", "list_id", "INTEGER"),
        ("note_items", "list_id", "INTEGER"),
        ("question_items", "list_id", "INTEGER"),
        ("gift_calendars", "list_id", "INTEGER"),
        ("user_preferences", "usos_ics_url", "VARCHAR(1000)"),
    ]
    for table, col, col_def in alters:
        try:
            async with conn.begin_nested():
                await conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col} {col_def}"))
        except Exception:
            pass


@asynccontextmanager
async def lifespan(_app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await _ensure_new_columns(conn)
    async with AsyncSessionLocal() as db:
        await seed_initial_data(db)
    scheduler_task = asyncio.create_task(push_scheduler_loop())
    try:
        yield
    finally:
        scheduler_task.cancel()
        try:
            await scheduler_task
        except asyncio.CancelledError:
            pass


app = FastAPI(title="TwoDo API", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(paywall.router)
app.include_router(tasks.router)
app.include_router(groceries.router)
app.include_router(calendar.router)
app.include_router(habits.router)
app.include_router(pwr.router)
app.include_router(collections.router)
app.include_router(lists.router)
app.include_router(couple_extras.router)
app.include_router(ws.router)


@app.get("/api/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "app": settings.app_name}


# Serve built React PWA in production (single-port Tailscale Serve friendly)
STATIC_DIR = Path(__file__).resolve().parents[1] / "static"
if STATIC_DIR.exists() and (STATIC_DIR / "index.html").exists():
    assets_dir = STATIC_DIR / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        candidate = STATIC_DIR / full_path
        if full_path and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(STATIC_DIR / "index.html")
