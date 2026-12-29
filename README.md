# TwoDo — Prywatny Planer dla Dwojga 💕

**TwoDo** to prywatna aplikacja webowa (**PWA**) zaprojektowana dla pary (2 konta: dane prywatne + wspólne z synchronizacją w czasie rzeczywistym), inspirowana stylem **iOS 26 Liquid Glass** oraz architekturą dedykowanych szablonów list znaną z *Planaway*.

Projekt powstał jako self-hostowana alternatywa działająca na iPhonie (po dodaniu do Ekranu Głównego) i komputerze — bez abonamentów, bez chmur trzecich i z pełną kontrolą nad danymi.

---

## Najważniejsze funkcje

### Ekran główny, Widżety i Personalizacja
- **Czysty start i własne listy** — tworzysz dowolną liczbę list z **18 gotowych szablonów**, nadając każdej własną nazwę, ikonę, kolor (lub motyw globalny) i widoczność (`💕 Wspólna` / `🔒 Prywatna`).
- **Przypinane interaktywne widżety** — wybrane listy możesz przypiąć bezpośrednio na górę ekranu głównego (odhaczanie zadań i zakupów, check-in nawyków, licznik dni razem, saldo budżetu, najbliższy termin PWr).
- **Motywy i Ustawienia** — 10 gotowych motywów kolorystycznych + dowolny własny kolor (picker HEX), tryby tła (*Jasny / Kolorowy / Ciemny*), układ ekranu (*Lista / Siatka*), początek tygodnia (*Poniedziałek / Niedziela*) i format `24h / AM-PM`.

### Wszystkie 18 szablonów list
| Kategoria | Szablony |
| :--- | :--- |
| **Planowanie** | **Zadania codzienne** (pasek 7 dni, przenoszenie nieukończonych, historia), **Checklista** (wyróżnienia *Highlight*, podzadania), **Wydarzenia / Kalendarz** (oś czasu z linią *Teraz*, cykliczność, **Wspólne wolne okna** bez zdradzania prywatnych tytułów), **Strefa PWr** (tygodnie `TN/TP`, import planu prosto z **linku iCal USOS** lub pliku `.ics`, **kalendarz akademicki PWr** z automatyczną zamianą dni i przerwami, odliczanie do egzaminów) |
| **Cele i nawyki** | **Nawyki** (7-dniowa siatka ikon, serie, liczniki wody/minut, wspólne wyzwania pary, statystyki i heatmapa), **Postanowienia** (rok, edytowalne *Słowo roku*, mierzalne cele np. `+50 PLN`, siatka *Twój rok*), **Wyzwania** (jednodniowe np. *5 km spaceru dziś*, własne terminy i *do końca roku*, rzucanie wyzwań partnerowi z powiadomieniem Push, cele liczbowe i nagrody) |
| **Kolekcje** | **Zakupy Live** (ilości, jednostki, kategorie sklepowe, natychmiastowy sync w sklepie, ponowne dodawanie), **Książki** (wizualna drewniana biblioteczka z kolorowymi grzbietami + **koło losowania**), **Filmy i seriale** (sezonowe pigułki `S1/S2`, 5-gwiazdkowe oceny + **koło losowania**), **Lista życzeń** (galeria zdjęć, waluty, odliczanie *Odczekaj przed zakupem* + **tajna rezerwacja prezentu** niewidoczna dla autora listy), **Budżet i wydatki** (podsumowanie miesięczne i automatyczne rozliczenie 50/50) |
| **Dla par i pisanie** | **Kalendarz niespodzianek** (bento siatka okienek z datą otwarcia, pocztówki *Air Mail* i *Washi Tape* z Polaroidami), **Randki i Bucket List** (filtry budżetu + **koło losowania randki**), **Licznik związku** (dni razem, rocznice, ważne daty), **Pytania** (lista lub tryb kart ze wspólnymi odpowiedziami), **Notatki** (przypinanie, interaktywne checklisty w treści), **Dziennik** (ściśle prywatny na backendzie, nastrój, **wbudowany szkicownik** i kalendarz rysunków) |

### Synchronizacja, Powiadomienia i *Paywall 1 Buziaka*
- **Real-time WebSockets** — obecność partnera online i natychmiastowe odświeżanie zmian na obu urządzeniach.
- **Web Push (VAPID) na iOS PWA** — automatycznie generowana para kluczy VAPID zapisywana w bazie + przycisk testowy w Ustawieniach.
- **Paywall 1 Buziaka 💋** — jednorazowy ekran aktywacji Premium dla konta partnerki z oczekiwaniem na żywo, potwierdzeniem po stronie dewelopera (`✅ Otrzymano buziaka`), zapisem na stałe w bazie, konfetti oraz przyciskiem dodatkowego buziaka wsparcia w Ustawieniach.

---

## Stack technologiczny
- **Backend:** Python 3.13, FastAPI (async), SQLAlchemy 2.0 (async), PostgreSQL (produkcja) / SQLite (lokalny dev), WebSockets, JWT (`HttpOnly` cookie + Bearer), `pywebpush` (VAPID).
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, `vite-plugin-pwa` (Workbox + Service Worker), Lucide Icons.
- **Infrastruktura:** Docker (multi-stage build serwujący API + PWA z jednego portu `8001`), Docker Compose, Tailscale Serve (automatyczny TLS/HTTPS + ACL).

---

## Szybki start lokalnie

### Backend (FastAPI + SQLite)
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate  |  Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8001
```

### Frontend (Vite dev server z proxy na `:8001`)
```bash
cd frontend
npm install
npm run dev
```
Otwórz `http://localhost:5173`. Domyślne konta startowe (konfigurowalne przez `.env`, sprawdź `.env.example`):
- Deweloper: `antoni` / `twodo123`
- Partnerka: `partnerka` / `twodo123`

### Testy
```bash
cd backend
pytest -v
```

---

## Wdrożenie produkcyjne (Oracle Cloud VM / VPS + Tailscale)

1. Skonfiguruj zmienne środowiskowe:
   ```bash
   cp .env.example .env
   # Ustaw silny SECRET_KEY oraz własne hasła w .env
   ```
2. Zbuduj i uruchom kontenery (PostgreSQL + FastAPI + zbudowana PWA):
   ```bash
   docker compose up -d --build
   ```
3. Wystaw aplikację bezpiecznie po HTTPS wewnątrz prywatnej sieci Tailscale:
   ```bash
   sudo tailscale serve --bg --https=8443 http://127.0.0.1:8001
   ```
4. *(Opcjonalnie)* Ogranicz dostęp konta partnerki wyłącznie do portu `:8443` za pomocą reguły ACL (wzór w [`scripts/tailscale-acl-example.json`](scripts/tailscale-acl-example.json)) oraz dodaj codzienny backup bazy:
   ```bash
   chmod +x scripts/backup-db.sh
   (crontab -l 2>/dev/null; echo "0 3 * * * $HOME/TwoDo/scripts/backup-db.sh") | crontab -
   ```
5. **Instalacja na iPhonie (PWA + Web Push):** otwórz adres Tailscale HTTPS w Safari → *Udostępnij* → *Dodaj do ekranu początkowego* → uruchom z ikony i włącz powiadomienia w **⚙️ Ustawienia → Powiadomienia**.

---

## Struktura repozytorium
```text
TwoDo/
├── backend/
│   ├── app/
│   │   ├── models/       # User, Planner, Habits, Collections, Lists, CoupleExtras, Push
│   │   ├── routers/      # FastAPI REST + WebSocket endpoints
│   │   ├── schemas/      # Pydantic v2 schemas
│   │   └── services/     # Auth, WebSocket manager, Web Push (VAPID), PWr calendar parser, seed
│   └── tests/            # Pytest end-to-end suite (14 testów)
├── frontend/
│   ├── public/           # icon.svg, push-sw.js (iOS Web Push handler)
│   └── src/
│       ├── components/   # Wszystkie 17 widoków, Widżety, ListInfoModal, Settings/Themes
│       ├── hooks/        # useSyncSocket (WebSocket live sync)
│       └── lib/          # API client, dynamiczny silnik motywów CSS
├── scripts/              # backup-db.sh, tailscale-acl-example.json, dev-preview.ps1
├── Dockerfile            # Multi-stage build (Node PWA -> Python FastAPI)
└── docker-compose.yml    # PostgreSQL 16 + TwoDo app
```

---

## Prywatność i bezpieczeństwo
- Pliki `.env`, lokalna baza `*.db`, `backend/static/` i zależności są wykluczone w `.gitignore`.
- Wszystkie trasy poza `/api/health` i `/api/auth/login` wymagają autoryzacji JWT, a dane prywatne (w tym Dziennik i tajne rezerwacje na Liście życzeń) są twardo odizolowane po stronie backendu.
