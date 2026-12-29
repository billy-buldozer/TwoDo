# TwoDo — Prywatny Planer dla Dwojga 💕

**TwoDo** to prywatna aplikacja webowa (**PWA**) zaprojektowana dla pary (2 konta: dane prywatne + wspólne z synchronizacją w czasie rzeczywistym), inspirowana stylem **iOS 26 Liquid Glass** oraz architekturą dedykowanych szablonów list znaną z *Planaway*.

Projekt powstał jako self-hostowana alternatywa działająca na iPhonie (po dodaniu do Ekranu Głównego) i komputerze — bez abonamentów, bez chmur trzecich i z pełną kontrolą nad danymi.

---

## Najważniejsze funkcje

### Ekran główny, Widżety i Personalizacja
- **Czysty start i własne listy** — tworzysz dowolną liczbę list z **18 gotowych szablonów**, nadając każdej własną nazwę, ikonę, kolor (lub motyw globalny) i widoczność (`💕 Wspólna` / `🔒 Prywatna`).
- **Przypinane interaktywne widżety** — wybrane listy możesz przypiąć bezpośrednio na górę ekranu głównego (odhaczanie zadań, wyzwań i zakupów, check-in nawyków, licznik dni razem, saldo budżetu, najbliższy termin PWr).
- **Motywy, Ikony i Ustawienia** — 10 gotowych motywów kolorystycznych + dowolny własny kolor (picker HEX), tryby tła (*Jasny / Kolorowy / Ciemny*), układ ekranu (*Lista / Siatka*), początek tygodnia (*Poniedziałek / Niedziela*), format `24h / AM-PM` oraz dedykowane ikony PNG pod iOS (`apple-touch-icon.png`, `pwa-192x192.png`, `pwa-512x512.png`).

### Wszystkie 18 szablonów list
| Kategoria | Szablony |
| :--- | :--- |
| **Planowanie** | **Zadania codzienne** (pasek 7 dni, przenoszenie nieukończonych, historia), **Checklista** (wyróżnienia *Highlight*, podzadania), **Wydarzenia / Kalendarz** (oś czasu z linią *Teraz*, wydarzenia całodniowe w strefie `Europe/Warsaw`, cykliczność, **przypomnienia Push**, **Wspólne wolne okna** bez zdradzania prywatnych tytułów), **Strefa PWr** (tygodnie `TN/TP`, import planu prosto z **linku iCal USOS** lub pliku `.ics`, **kalendarz akademicki PWr** z automatyczną zamianą dni i przerwami, odliczanie do egzaminów) |
| **Cele i nawyki** | **Nawyki** (7-dniowa siatka ikon, serie, liczniki wody/minut, wspólne wyzwania pary, statystyki i heatmapa), **Postanowienia** (rok, edytowalne *Słowo roku*, mierzalne cele np. `+50 PLN`, siatka *Twój rok*), **Wyzwania** (jednodniowe np. *5 km spaceru dziś*, własne terminy i *do końca roku*, rzucanie wyzwań partnerowi z powiadomieniem Push, cele liczbowe i nagrody) |
| **Kolekcje** | **Zakupy Live** (ilości, jednostki, kategorie sklepowe, natychmiastowy sync w sklepie, ponowne dodawanie), **Książki** (wizualna drewniana biblioteczka z kolorowymi grzbietami + **koło losowania**), **Filmy i seriale** (sezonowe pigułki `S1/S2`, 5-gwiazdkowe oceny + **koło losowania**), **Lista życzeń** (galeria zdjęć, waluty, odliczanie *Odczekaj przed zakupem* + **tajna rezerwacja prezentu** niewidoczna dla autora listy), **Budżet i wydatki** (podsumowanie miesięczne i automatyczne rozliczenie 50/50) |
| **Dla par i pisanie** | **Kalendarz niespodzianek** (bento siatka okienek z datą otwarcia, pocztówki *Air Mail* i *Washi Tape* z Polaroidami), **Randki i Bucket List** (filtry budżetu + **koło losowania randki**), **Licznik związku** (dni razem, rocznice, ważne daty), **Pytania** (lista lub tryb kart ze wspólnymi odpowiedziami), **Notatki** (przypinanie, interaktywne checklisty w treści), **Dziennik** (ściśle prywatny na backendzie, nastrój, **wbudowany szkicownik** i kalendarz rysunków) |

### Synchronizacja, Powiadomienia Web Push i *Paywall 1 Buziaka*
- **Real-time WebSockets** — obecność partnera online i natychmiastowe odświeżanie zmian na obu urządzeniach.
- **Web Push (VAPID) na iOS PWA & Desktop** — automatycznie generowana para kluczy VAPID zapisywana w bazie + harmonogram w tle z deduplikacją (`PushDeliveryLog`):
  - **Poranne podsumowanie dnia** o godzinie ustawionej przez użytkownika (domyślnie `08:30`, strefa `Europe/Warsaw`),
  - **Przypomnienia przed wydarzeniami z Kalendarza** (`15 min / 30 min / 1 godz. / 2 godz. / 1 dzień przed`, a dla całodniowych rano o `09:00`),
  - **Powiadomienia na żywo między partnerami**: Paywall 1 Buziaka i buziaki wsparcia, wspólne zadania (dodanie i ukończenie), wspólne wydarzenia, lista zakupów, wyzwania (rzucone, wspólne i zaliczone), pomysły na randki, wspólne wydatki, notatki, pytania dnia i kalendarze niespodzianek.
- **Paywall 1 Buziaka 💋** — jednorazowy ekran aktywacji Premium dla konta partnerki z oczekiwaniem na żywo, potwierdzeniem po stronie dewelopera (`✅ Otrzymano buziaka`), zapisem na stałe w bazie, konfetti oraz przyciskiem dodatkowego buziaka wsparcia w Ustawieniach.

---

## Stack technologiczny
- **Backend:** Python 3.12+, FastAPI (async), SQLAlchemy 2.0 (async), PostgreSQL (produkcja) / SQLite (lokalny dev), WebSockets, JWT (`HttpOnly` cookie + Bearer), `pywebpush` + `py-vapid` (VAPID), wbudowany asynchroniczny scheduler powiadomień.
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, `vite-plugin-pwa` (Workbox + Service Worker), Lucide Icons.
- **Infrastruktura:** Docker / Docker Compose **lub** natywne wdrożenie `systemd` + lokalny PostgreSQL + Tailscale Serve (osobny port lub dedykowany lekki węzeł userspace `tailscaled` dla własnej domeny `https://twodo.<tailnet>.ts.net`).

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

### Opcja A: Docker Compose (najszybsza)
1. Skonfiguruj zmienne środowiskowe:
   ```bash
   cp .env.example .env
   # Ustaw silny SECRET_KEY, POSTGRES_PASSWORD oraz własne dane kont w .env
   ```
2. Zbuduj i uruchom kontenery (PostgreSQL + FastAPI + zbudowana PWA):
   ```bash
   docker compose up -d --build
   ```

### Opcja B: Natywnie (`systemd` + lokalny PostgreSQL, lekka dla małych VM)
1. Utwórz w PostgreSQL odizolowaną rolę i bazę `twodo` oraz skonfiguruj `.env` (`chmod 600`).
2. Zainstaluj zależności w `backend/.venv`, zbuduj frontend (`npm ci && npm run build`) i skopiuj `frontend/dist` do `backend/static`.
3. Uruchom `uvicorn app.main:app --host 127.0.0.1 --port 8001` jako usługę `systemd`.

### Wystawienie po HTTPS przez Tailscale
- **Na osobnym porcie istniejącej maszyny:**
  ```bash
  sudo tailscale serve --bg --https=8443 http://127.0.0.1:8001
  ```
  *(Opcjonalnie ogranicz dostęp partnera wyłącznie do `:8443` przez ACL — wzór w [`scripts/tailscale-acl-example.json`](scripts/tailscale-acl-example.json)).*
- **Lub jako dedykowany węzeł `https://twodo.<tailnet>.ts.net` (port `443`, 100% izolacji):** uruchom osobny lekki proces `tailscaled --tun=userspace-networking --statedir=/var/lib/tailscale-twodo --socket=/run/tailscale-twodo/tailscaled.sock` i podepnij `tailscale --socket=... serve --bg http://127.0.0.1:8001`, a następnie udostępnij partnerowi w panelu Tailscale wyłącznie węzeł `twodo`.
- **Codzienny backup bazy:**
  ```bash
  chmod +x scripts/backup-db.sh
  (crontab -l 2>/dev/null; echo "0 3 * * * $HOME/TwoDo/scripts/backup-db.sh") | crontab -
  ```
- **Instalacja na iPhonie (PWA + Web Push):** otwórz adres Tailscale HTTPS w Safari → *Udostępnij* → *Dodaj do ekranu początkowego* → uruchom z ikony TwoDo i włącz powiadomienia w **⚙️ Ustawienia → Powiadomienia**.

---

## Struktura repozytorium
```text
TwoDo/
├── backend/
│   ├── app/
│   │   ├── models/       # User, Planner, Habits, Collections, Lists, CoupleExtras, Challenges, Push
│   │   ├── routers/      # FastAPI REST + WebSocket endpoints
│   │   ├── schemas/      # Pydantic v2 schemas
│   │   └── services/     # Auth, WS manager, Web Push (VAPID), Push scheduler, PWr calendar parser, seed
│   └── tests/            # Pytest end-to-end suite (16 testów)
├── frontend/
│   ├── public/           # apple-touch-icon.png, pwa-192/512.png, favicon.png, icon.svg, push-sw.js
│   └── src/
│       ├── components/   # Wszystkie 18 widoków, Widżety, ListInfoModal, Settings/Themes
│       ├── hooks/        # useSyncSocket (WebSocket live sync)
│       └── lib/          # API client, polska odmiana liczebników, dynamiczny silnik motywów CSS
├── scripts/              # backup-db.sh, tailscale-acl-example.json, dev-preview.ps1
├── Dockerfile            # Multi-stage build (Node PWA -> Python FastAPI)
└── docker-compose.yml    # PostgreSQL 16 + TwoDo app
```

---

## Prywatność i bezpieczeństwo
- Pliki `.env`, lokalna baza `*.db`, `backend/static/` i zależności są wykluczone w `.gitignore`.
- Wszystkie trasy poza `/api/health` i `/api/auth/login` wymagają autoryzacji JWT, a dane prywatne (w tym Dziennik i tajne rezerwacje na Liście życzeń) są twardo odizolowane po stronie backendu.
