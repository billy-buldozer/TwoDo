from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.models.collections import QuestionItem
from app.models.user import CoupleSettings, User
from app.services.auth import hash_password

DEFAULT_QUESTIONS = [
    ("Jak wygląda dla Ciebie idealny, zwykły dzień?", "Dla nas"),
    ("Kiedy czujesz się najbardziej sobą?", "Refleksja"),
    ("Jakie 3 słowa najlepiej Cię opisują zdaniem bliskich?", "O sobie"),
    ("Jakie wspólne wspomnienie najbardziej poprawia Ci humor?", "Dla nas"),
    ("Gdzie chciałabyś/chciałbyś polecieć razem w tym roku?", "Marzenia"),
    ("Co małego mogę zrobić częściej, żeby sprawić Ci radość?", "Dla nas"),
    ("Jaki film lub serial moglibyśmy obejrzeć bez końca?", "Rozrywka"),
    ("Z czego w ostatnim roku jesteś najbardziej dumna/dumny?", "Refleksja"),
    ("Jak wygląda nasza wymarzona niedziela bez żadnych obowiązków?", "Dla nas"),
    ("Jaki nowy nawyk lub pasję chcesz zacząć w tym roku?", "Cele"),
]


async def seed_initial_data(db: AsyncSession) -> None:
    settings = get_settings()

    existing_users = (await db.execute(select(User))).scalars().all()
    if not existing_users:
        dev = User(
            username=settings.dev_username.lower(),
            display_name=settings.dev_display_name,
            role="developer",
            password_hash=hash_password(settings.dev_password),
            avatar_emoji="🦊",
            accent_color="sage",
            premium_unlocked=True,
            kiss_payment_status="approved",
            kiss_count=0,
        )
        partner = User(
            username=settings.partner_username.lower(),
            display_name=settings.partner_display_name,
            role="partner",
            password_hash=hash_password(settings.partner_password),
            avatar_emoji="🐰",
            accent_color="blush",
            premium_unlocked=False,
            kiss_payment_status="none",
            kiss_count=0,
        )
        db.add_all([dev, partner])

    couple = (await db.execute(select(CoupleSettings).where(CoupleSettings.id == 1))).scalar_one_or_none()
    if not couple:
        db.add(
            CoupleSettings(
                id=1,
                couple_name="TwoDo",
                relationship_start_date=settings.relationship_start_date,
                pwr_semester_start="2026-10-01",
                pwr_odd_week_first=True,
            )
        )

    await db.commit()

    existing_questions = (await db.execute(select(QuestionItem))).scalars().all()
    if not existing_questions:
        first_user = (await db.execute(select(User).order_by(User.id.asc()))).scalars().first()
        if first_user:
            for idx, (prompt, cat) in enumerate(DEFAULT_QUESTIONS, start=1):
                db.add(
                    QuestionItem(
                        owner_id=first_user.id,
                        visibility="shared",
                        prompt=prompt,
                        category=cat,
                        answers={},
                        position=idx,
                    )
                )
            await db.commit()
