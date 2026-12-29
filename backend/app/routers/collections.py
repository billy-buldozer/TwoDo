from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.collections import (
    BookItem,
    GiftCalendar,
    JournalEntry,
    NoteItem,
    QuestionItem,
    WatchItem,
    WishlistItem,
)
from app.models.user import User
from app.schemas.collections import (
    BookCreate,
    BookOut,
    BookUpdate,
    GiftCalendarCreate,
    GiftCalendarOut,
    GiftCalendarUpdate,
    JournalOut,
    JournalUpsert,
    NoteCreate,
    NoteOut,
    NoteUpdate,
    QuestionAnswerInput,
    QuestionCreate,
    QuestionOut,
    WatchCreate,
    WatchOut,
    WatchUpdate,
    WishlistCreate,
    WishlistOut,
    WishlistUpdate,
)
from app.services.auth import get_current_user
from app.services.push import notify_partner_push
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/api", tags=["collections"])

DOOR_STYLES = ["pink", "confetti", "purple", "yellow", "balloons", "cupcakes", "teal", "hearts", "giftwrap", "airmail"]


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _can_access(item_visibility: str, owner_id: int, user_id: int) -> bool:
    return item_visibility == "shared" or owner_id == user_id


def _wishlist_to_out(item: WishlistItem, viewer_id: int) -> WishlistOut:
    is_owner = item.owner_id == viewer_id
    return WishlistOut(
        id=item.id,
        owner_id=item.owner_id,
        list_id=item.list_id,
        visibility=item.visibility,
        title=item.title,
        price=item.price,
        currency=item.currency,
        photo_url=item.photo_url,
        link=item.link,
        wait_days=item.wait_days,
        notes=item.notes,
        reserved_by_me=(item.reserved_by_id == viewer_id),
        # Owner never sees that partner secretly reserved their gift!
        reserved_by_partner_visible=(False if is_owner else item.reserved_by_id is not None),
        completed=item.completed,
        completed_at=item.completed_at,
        created_at=item.created_at,
    )


# ─── BOOKS ────────────────────────────────────────────────────────
@router.get("/books", response_model=list[BookOut])
async def list_books(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    stmt = (
        select(BookItem)
        .where(or_(BookItem.visibility == "shared", BookItem.owner_id == user.id))
        .order_by(BookItem.created_at.desc())
    )
    return list((await db.execute(stmt)).scalars().all())


@router.post("/books", response_model=BookOut)
async def create_book(
    payload: BookCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    book = BookItem(owner_id=user.id, **payload.model_dump())
    db.add(book)
    await db.commit()
    await db.refresh(book)
    await ws_manager.broadcast({"type": "collections.changed", "payload": {"kind": "books"}})
    return book


@router.patch("/books/{book_id}", response_model=BookOut)
async def update_book(
    book_id: int,
    payload: BookUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    book = await db.get(BookItem, book_id)
    if not book or not _can_access(book.visibility, book.owner_id, user.id):
        raise HTTPException(status_code=404, detail="Nie znaleziono książki.")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(book, k, v)
    await db.commit()
    await db.refresh(book)
    await ws_manager.broadcast({"type": "collections.changed", "payload": {"kind": "books"}})
    return book


@router.delete("/books/{book_id}")
async def delete_book(
    book_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    book = await db.get(BookItem, book_id)
    if not book or not _can_access(book.visibility, book.owner_id, user.id):
        raise HTTPException(status_code=404, detail="Nie znaleziono książki.")
    await db.delete(book)
    await db.commit()
    await ws_manager.broadcast({"type": "collections.changed", "payload": {"kind": "books"}})
    return {"ok": True}


# ─── WATCHLIST ────────────────────────────────────────────────────
@router.get("/watchlist", response_model=list[WatchOut])
async def list_watchlist(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    stmt = (
        select(WatchItem)
        .where(or_(WatchItem.visibility == "shared", WatchItem.owner_id == user.id))
        .order_by(WatchItem.created_at.desc())
    )
    return list((await db.execute(stmt)).scalars().all())


@router.post("/watchlist", response_model=WatchOut)
async def create_watch_item(
    payload: WatchCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    item = WatchItem(
        owner_id=user.id,
        **payload.model_dump(),
        completed_at=_utcnow() if payload.status == "finished" else None,
    )
    db.add(item)
    await db.commit()
    await db.refresh(item)
    await ws_manager.broadcast({"type": "collections.changed", "payload": {"kind": "watchlist"}})
    return item


@router.patch("/watchlist/{item_id}", response_model=WatchOut)
async def update_watch_item(
    item_id: int,
    payload: WatchUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    item = await db.get(WatchItem, item_id)
    if not item or not _can_access(item.visibility, item.owner_id, user.id):
        raise HTTPException(status_code=404, detail="Nie znaleziono tytułu.")
    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(item, k, v)
    if data.get("status") == "finished" and not item.completed_at:
        item.completed_at = _utcnow()
    elif data.get("status") in {"up_next", "watching"}:
        item.completed_at = None
    await db.commit()
    await db.refresh(item)
    await ws_manager.broadcast({"type": "collections.changed", "payload": {"kind": "watchlist"}})
    return item


@router.delete("/watchlist/{item_id}")
async def delete_watch_item(
    item_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    item = await db.get(WatchItem, item_id)
    if not item or not _can_access(item.visibility, item.owner_id, user.id):
        raise HTTPException(status_code=404, detail="Nie znaleziono tytułu.")
    await db.delete(item)
    await db.commit()
    await ws_manager.broadcast({"type": "collections.changed", "payload": {"kind": "watchlist"}})
    return {"ok": True}


# ─── WISHLIST ─────────────────────────────────────────────────────
@router.get("/wishlist", response_model=list[WishlistOut])
async def list_wishlist(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    stmt = (
        select(WishlistItem)
        .where(or_(WishlistItem.visibility == "shared", WishlistItem.owner_id == user.id))
        .order_by(WishlistItem.completed.asc(), WishlistItem.created_at.desc())
    )
    items = (await db.execute(stmt)).scalars().all()
    return [_wishlist_to_out(i, user.id) for i in items]


@router.post("/wishlist", response_model=WishlistOut)
async def create_wishlist_item(
    payload: WishlistCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    item = WishlistItem(owner_id=user.id, **payload.model_dump())
    db.add(item)
    await db.commit()
    await db.refresh(item)
    await ws_manager.broadcast({"type": "collections.changed", "payload": {"kind": "wishlist"}})
    return _wishlist_to_out(item, user.id)


@router.patch("/wishlist/{item_id}", response_model=WishlistOut)
async def update_wishlist_item(
    item_id: int,
    payload: WishlistUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    item = await db.get(WishlistItem, item_id)
    if not item or not _can_access(item.visibility, item.owner_id, user.id):
        raise HTTPException(status_code=404, detail="Nie znaleziono życzenia.")
    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(item, k, v)
    if "completed" in data:
        item.completed_at = _utcnow() if data["completed"] else None
    await db.commit()
    await db.refresh(item)
    await ws_manager.broadcast({"type": "collections.changed", "payload": {"kind": "wishlist"}})
    return _wishlist_to_out(item, user.id)


@router.post("/wishlist/{item_id}/toggle-reserve", response_model=WishlistOut)
async def toggle_reserve_wishlist_item(
    item_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    item = await db.get(WishlistItem, item_id)
    if not item or item.visibility != "shared":
        raise HTTPException(status_code=404, detail="Nie znaleziono życzenia.")
    if item.owner_id == user.id:
        raise HTTPException(status_code=400, detail="Możesz zarezerwować tajnie tylko prezent dla partnera.")
    item.reserved_by_id = None if item.reserved_by_id == user.id else user.id
    await db.commit()
    await db.refresh(item)
    return _wishlist_to_out(item, user.id)


@router.delete("/wishlist/{item_id}")
async def delete_wishlist_item(
    item_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    item = await db.get(WishlistItem, item_id)
    if not item or not _can_access(item.visibility, item.owner_id, user.id):
        raise HTTPException(status_code=404, detail="Nie znaleziono życzenia.")
    await db.delete(item)
    await db.commit()
    await ws_manager.broadcast({"type": "collections.changed", "payload": {"kind": "wishlist"}})
    return {"ok": True}


# ─── NOTES ────────────────────────────────────────────────────────
@router.get("/notes", response_model=list[NoteOut])
async def list_notes(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    stmt = (
        select(NoteItem)
        .where(or_(NoteItem.visibility == "shared", NoteItem.owner_id == user.id))
        .order_by(NoteItem.pinned.desc(), NoteItem.updated_at.desc())
    )
    return list((await db.execute(stmt)).scalars().all())


@router.post("/notes", response_model=NoteOut)
async def create_note(
    payload: NoteCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    note = NoteItem(owner_id=user.id, **payload.model_dump())
    db.add(note)
    await db.commit()
    await db.refresh(note)
    await ws_manager.broadcast({"type": "collections.changed", "payload": {"kind": "notes"}})
    if note.visibility == "shared":
        await notify_partner_push(
            db,
            user,
            title="TwoDo 📝 Nowa wspólna notatka",
            body=f"{user.display_name}: {note.title}",
        )
    return note


@router.patch("/notes/{note_id}", response_model=NoteOut)
async def update_note(
    note_id: int,
    payload: NoteUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    note = await db.get(NoteItem, note_id)
    if not note or not _can_access(note.visibility, note.owner_id, user.id):
        raise HTTPException(status_code=404, detail="Nie znaleziono notatki.")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(note, k, v)
    note.updated_at = _utcnow()
    await db.commit()
    await db.refresh(note)
    await ws_manager.broadcast({"type": "collections.changed", "payload": {"kind": "notes"}})
    return note


@router.delete("/notes/{note_id}")
async def delete_note(
    note_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    note = await db.get(NoteItem, note_id)
    if not note or not _can_access(note.visibility, note.owner_id, user.id):
        raise HTTPException(status_code=404, detail="Nie znaleziono notatki.")
    await db.delete(note)
    await db.commit()
    await ws_manager.broadcast({"type": "collections.changed", "payload": {"kind": "notes"}})
    return {"ok": True}


# ─── JOURNAL (STRICTLY PRIVATE TO CURRENT USER) ───────────────────
@router.get("/journal", response_model=list[JournalOut])
async def list_journal(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    stmt = (
        select(JournalEntry)
        .where(JournalEntry.owner_id == user.id)
        .order_by(JournalEntry.entry_date.desc())
    )
    return list((await db.execute(stmt)).scalars().all())


@router.put("/journal", response_model=JournalOut)
async def upsert_journal(
    payload: JournalUpsert,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    stmt = select(JournalEntry).where(
        JournalEntry.owner_id == user.id,
        JournalEntry.entry_date == payload.entry_date,
    )
    entry = (await db.execute(stmt)).scalar_one_or_none()
    if entry:
        entry.title = payload.title
        entry.content = payload.content
        entry.mood = payload.mood
        entry.drawing_data = payload.drawing_data
        entry.updated_at = _utcnow()
    else:
        entry = JournalEntry(owner_id=user.id, **payload.model_dump())
        db.add(entry)
    await db.commit()
    await db.refresh(entry)
    return entry


@router.delete("/journal/{entry_id}")
async def delete_journal(
    entry_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    entry = await db.get(JournalEntry, entry_id)
    if not entry or entry.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Nie znaleziono wpisu w dzienniku.")
    await db.delete(entry)
    await db.commit()
    return {"ok": True}


# ─── QUESTIONS ────────────────────────────────────────────────────
@router.get("/questions", response_model=list[QuestionOut])
async def list_questions(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    stmt = (
        select(QuestionItem)
        .where(or_(QuestionItem.visibility == "shared", QuestionItem.owner_id == user.id))
        .order_by(QuestionItem.position.asc(), QuestionItem.id.asc())
    )
    return list((await db.execute(stmt)).scalars().all())


@router.post("/questions", response_model=QuestionOut)
async def create_question(
    payload: QuestionCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    q = QuestionItem(owner_id=user.id, **payload.model_dump())
    db.add(q)
    await db.commit()
    await db.refresh(q)
    await ws_manager.broadcast({"type": "collections.changed", "payload": {"kind": "questions"}})
    if q.visibility == "shared":
        await notify_partner_push(
            db,
            user,
            title="TwoDo ❓ Nowe pytanie dla Was",
            body=f"{user.display_name} pyta: {q.prompt[:120]}",
        )
    return q


@router.post("/questions/{question_id}/answer", response_model=QuestionOut)
async def answer_question(
    question_id: int,
    payload: QuestionAnswerInput,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    q = await db.get(QuestionItem, question_id)
    if not q or not _can_access(q.visibility, q.owner_id, user.id):
        raise HTTPException(status_code=404, detail="Nie znaleziono pytania.")
    answers = dict(q.answers or {})
    if payload.text.strip():
        answers[str(user.id)] = {
            "text": payload.text.strip(),
            "author": user.display_name,
            "emoji": user.avatar_emoji,
            "updated_at": _utcnow().isoformat(),
        }
    else:
        answers.pop(str(user.id), None)
    q.answers = answers
    await db.commit()
    await db.refresh(q)
    await ws_manager.broadcast({"type": "collections.changed", "payload": {"kind": "questions"}})
    if q.visibility == "shared" and payload.text.strip():
        await notify_partner_push(
            db,
            user,
            title=f"TwoDo 💬 {user.display_name} odpowiedział(a) na pytanie",
            body=f"„{q.prompt[:100]}”",
        )
    return q


@router.delete("/questions/{question_id}")
async def delete_question(
    question_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    q = await db.get(QuestionItem, question_id)
    if not q or not _can_access(q.visibility, q.owner_id, user.id):
        raise HTTPException(status_code=404, detail="Nie znaleziono pytania.")
    await db.delete(q)
    await db.commit()
    await ws_manager.broadcast({"type": "collections.changed", "payload": {"kind": "questions"}})
    return {"ok": True}


# ─── GIFT CALENDARS ───────────────────────────────────────────────
@router.get("/gift-calendars", response_model=list[GiftCalendarOut])
async def list_gift_calendars(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    stmt = (
        select(GiftCalendar)
        .where(or_(GiftCalendar.visibility == "shared", GiftCalendar.owner_id == user.id))
        .order_by(GiftCalendar.created_at.desc())
    )
    return list((await db.execute(stmt)).scalars().all())


@router.post("/gift-calendars", response_model=GiftCalendarOut)
async def create_gift_calendar(
    payload: GiftCalendarCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    doors_data = (
        [d.model_dump() for d in payload.doors]
        if payload.doors is not None
        else [
            {
                "day": i,
                "title": f"Niespodzianka #{i}",
                "note": "Mała wiadomość specjalnie dla Ciebie 💕",
                "photo_url": None,
                "style": DOOR_STYLES[(i - 1) % len(DOOR_STYLES)],
                "opened_at": None,
            }
            for i in range(1, payload.total_days + 1)
        ]
    )
    cal = GiftCalendar(
        owner_id=user.id,
        list_id=payload.list_id,
        visibility=payload.visibility,
        title=payload.title,
        subtitle=payload.subtitle,
        from_name=payload.from_name or user.display_name,
        theme=payload.theme,
        start_date=payload.start_date,
        total_days=payload.total_days,
        doors=doors_data,
    )
    db.add(cal)
    await db.commit()
    await db.refresh(cal)
    await ws_manager.broadcast({"type": "collections.changed", "payload": {"kind": "gift_calendars"}})
    if cal.visibility == "shared":
        await notify_partner_push(
            db,
            user,
            title="TwoDo 🎁 Kalendarz niespodzianek!",
            body=f"{user.display_name} przygotował(a) dla Ciebie: {cal.title}",
        )
    return cal


@router.patch("/gift-calendars/{cal_id}", response_model=GiftCalendarOut)
async def update_gift_calendar(
    cal_id: int,
    payload: GiftCalendarUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    cal = await db.get(GiftCalendar, cal_id)
    if not cal or not _can_access(cal.visibility, cal.owner_id, user.id):
        raise HTTPException(status_code=404, detail="Nie znaleziono kalendarza niespodzianek.")
    data = payload.model_dump(exclude_unset=True)
    if "doors" in data and payload.doors is not None:
        cal.doors = [d.model_dump() for d in payload.doors]
        data.pop("doors")
    for k, v in data.items():
        setattr(cal, k, v)
    cal.updated_at = _utcnow()
    await db.commit()
    await db.refresh(cal)
    await ws_manager.broadcast({"type": "collections.changed", "payload": {"kind": "gift_calendars"}})
    return cal


@router.delete("/gift-calendars/{cal_id}")
async def delete_gift_calendar(
    cal_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    cal = await db.get(GiftCalendar, cal_id)
    if not cal or not _can_access(cal.visibility, cal.owner_id, user.id):
        raise HTTPException(status_code=404, detail="Nie znaleziono kalendarza niespodzianek.")
    await db.delete(cal)
    await db.commit()
    await ws_manager.broadcast({"type": "collections.changed", "payload": {"kind": "gift_calendars"}})
    return {"ok": True}
