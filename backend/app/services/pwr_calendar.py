import html
import re
from datetime import date, datetime, timezone
from typing import Any

import httpx

PWR_ACADEMIC_CALENDAR_URL = "https://pwr.edu.pl/studenci/kalendarz-akademicki"

MONTH_MAP: dict[str, int] = {
    "i": 1, "stycznia": 1, "styczeń": 1, "sty": 1,
    "ii": 2, "lutego": 2, "luty": 2, "lut": 2,
    "iii": 3, "marca": 3, "marzec": 3, "mar": 3,
    "iv": 4, "kwietnia": 4, "kwiecień": 4, "kwi": 4,
    "v": 5, "maja": 5, "maj": 5,
    "vi": 6, "czerwca": 6, "czerwiec": 6, "cze": 6,
    "vii": 7, "lipca": 7, "lipiec": 7, "lip": 7,
    "viii": 8, "sierpnia": 8, "sierpień": 8, "sie": 8,
    "ix": 9, "września": 9, "wrzesień": 9, "wrz": 9,
    "x": 10, "października": 10, "październik": 10, "paź": 10,
    "xi": 11, "listopada": 11, "listopad": 11, "lis": 11,
    "xii": 12, "grudnia": 12, "grudzień": 12, "gru": 12,
}

WEEKDAY_PATTERNS: list[tuple[str, int]] = [
    (r"poniedzia[łl]k\w*|poniedzia[łl]ek", 0),
    (r"wtork\w*|wtorek", 1),
    (r"[śs]rod\w*", 2),
    (r"czwartk\w*|czwartek", 3),
    (r"pi[ąęa]tk\w*|pi[ąęa]tek", 4),
    (r"sobot\w*", 5),
    (r"niedziel\w*", 6),
]

DATE_TOKEN_RE = re.compile(
    r"(\d{1,2})\s+([IVX]{1,4}|stycznia|lutego|marca|kwietnia|maja|czerwca|lipca|sierpnia|września|października|listopada|grudnia)(?:\s+(\d{4}))?(?:\s*r\.?)?",
    re.IGNORECASE,
)


def _parse_polish_date(day_s: str, month_s: str, year_s: str | None, fallback_year: int) -> str | None:
    m = MONTH_MAP.get(month_s.lower())
    if not m:
        return None
    y = int(year_s) if year_s else fallback_year
    try:
        return date(y, m, int(day_s)).isoformat()
    except ValueError:
        return None


def _extract_dates(line: str, default_year: int) -> list[str]:
    matches = list(DATE_TOKEN_RE.finditer(line))
    # Back-propagate year when first date omits year (e.g. "od 1 III do 5 III 2027 r.")
    explicit_year = next((int(m.group(3)) for m in reversed(matches) if m.group(3)), default_year)
    out: list[str] = []
    for m in matches:
        iso = _parse_polish_date(m.group(1), m.group(2), m.group(3), explicit_year)
        if iso:
            out.append(iso)
    return out


def _detect_weekday(text: str) -> int | None:
    low = text.lower()
    for pat, idx in WEEKDAY_PATTERNS:
        if re.search(pat, low):
            return idx
    return None


def _detect_parity(text: str) -> str | None:
    low = text.lower()
    if "nieparzyst" in low:
        return "TN"
    if "parzyst" in low:
        return "TP"
    return None


def parse_pwr_academic_html(raw_html: str) -> dict[str, Any]:
    """Parse official https://pwr.edu.pl/studenci/kalendarz-akademicki HTML into structured rules."""
    cleaned = re.sub(r"<script[\s\S]*?</script>|<style[\s\S]*?</style>", "", raw_html, flags=re.IGNORECASE)
    text = html.unescape(re.sub(r"<[^>]+>", "\n", cleaned))
    lines = [re.sub(r"\s+", " ", ln).strip() for ln in text.splitlines() if ln.strip()]

    # Restrict to the main academic calendar content block
    start_idx = next((i for i, l in enumerate(lines) if re.match(r"^Semestr\s+(zimowy|letni)\s+\d{4}", l, re.I)), 0)
    end_idx = next((i for i in range(start_idx, len(lines)) if lines[i].startswith("Pobierz") or lines[i].startswith("Drukuj")), len(lines))
    body_lines = lines[start_idx:end_idx]

    semesters: list[dict[str, Any]] = []
    days_off: list[dict[str, Any]] = []
    swaps: list[dict[str, Any]] = []
    mixed_weeks: list[dict[str, Any]] = []

    current_sem: dict[str, Any] | None = None
    default_year = datetime.now(timezone.utc).year

    for line in body_lines:
        # Semester header: "Semestr zimowy 2026/2027"
        sem_m = re.match(r"^(Semestr\s+(zimowy|letni)\s+(\d{4})(?:/(\d{4}))?)", line, re.I)
        if sem_m:
            default_year = int(sem_m.group(3))
            current_sem = {
                "name": sem_m.group(1),
                "kind": sem_m.group(2).lower(),
                "start_date": None,
                "end_date": None,
                "classes_start": None,
                "classes_end": None,
                "exam_start": None,
                "exam_end": None,
                "break_start": None,
                "break_end": None,
            }
            semesters.append(current_sem)
            continue

        low = line.lower()
        dates = _extract_dates(line, default_year)

        # Semester duration
        if current_sem and re.search(r"semestr\s+(zimowy|letni)\s+rozpoczyna\s+się", low) and len(dates) >= 2:
            current_sem["start_date"] = dates[0]
            current_sem["end_date"] = dates[1]
            continue

        # Classes start/end (skip VII semestr special line)
        if current_sem and "zajęcia zorganizowane rozpoczynają się" in low and len(dates) >= 2:
            current_sem["classes_start"] = dates[0]
            current_sem["classes_end"] = dates[1]
            continue

        # Exam session (main, not VII semestr)
        if current_sem and low.startswith("sesja egzaminacyjna obejmuje") and len(dates) >= 2:
            current_sem["exam_start"] = dates[0]
            current_sem["exam_end"] = dates[1]
            days_off.append({
                "start_date": dates[0],
                "end_date": dates[1],
                "title": f"Sesja egzaminacyjna ({current_sem['kind']})",
                "kind": "exam",
            })
            continue

        # Semester break
        if current_sem and low.startswith("przerwa międzysemestralna") and len(dates) >= 2:
            current_sem["break_start"] = dates[0]
            current_sem["break_end"] = dates[1]
            days_off.append({
                "start_date": dates[0],
                "end_date": dates[1],
                "title": "Przerwa międzysemestralna",
                "kind": "break",
            })
            continue

        # Holidays range (Ferie świąteczne / Ferie wielkanocne)
        if low.startswith("ferie") and len(dates) >= 2:
            label = line.split("trwają")[0].strip().rstrip(":")
            days_off.append({
                "start_date": dates[0],
                "end_date": dates[1],
                "title": label,
                "kind": "break",
            })
            continue

        # Mixed week ("w cyklu mieszanym")
        if "cyklu mieszanym" in low and len(dates) >= 2:
            mixed_weeks.append({
                "start_date": dates[0],
                "end_date": dates[1],
                "note": "Cykl mieszany: 1. godz. z tygodnia nieparzystego (TN), 2. godz. z parzystego (TP).",
            })
            continue

        # Day swap ("zajęcia jak w ...")
        swap_m = re.search(r"zajęcia\s+jak\s+w[e]?\s+(.+)$", line, re.I)
        if swap_m and dates:
            target_text = swap_m.group(1).strip()
            target_wd = _detect_weekday(target_text)
            target_parity = _detect_parity(target_text)
            if target_wd is not None and target_parity in ("TN", "TP"):
                swaps.append({
                    "date": dates[0],
                    "target_weekday": target_wd,
                    "target_parity": target_parity,
                    "target_label": target_text,
                    "note": line,
                })
                continue

        # Single day off ("6 I 2027 r. – Trzech Króli", "2 XI 2026 r. – dzień wolny od zajęć")
        if dates and ("–" in line or " - " in line) and any(
            kw in low for kw in ("wolny", "święto", "trzech króli", "inauguracja", "juwenalia", "boże ciało", "konstytucji")
        ):
            parts = re.split(r"\s*[–-]\s*", line, maxsplit=1)
            title = parts[1].strip() if len(parts) > 1 else line
            days_off.append({
                "start_date": dates[0],
                "end_date": dates[0],
                "title": title,
                "kind": "holiday",
            })

    return {
        "source_url": PWR_ACADEMIC_CALENDAR_URL,
        "semesters": semesters,
        "days_off": days_off,
        "swaps": swaps,
        "mixed_weeks": mixed_weeks,
    }


async def fetch_pwr_academic_calendar(url: str = PWR_ACADEMIC_CALENDAR_URL) -> dict[str, Any]:
    """Fetch official PWr academic calendar forcing IPv4 (avoids IPv6 connect timeout on pwr.edu.pl)."""
    transport = httpx.AsyncHTTPTransport(local_address="0.0.0.0")
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "pl-PL,pl;q=0.9",
    }
    async with httpx.AsyncClient(transport=transport, follow_redirects=True, timeout=15.0) as client:
        resp = await client.get(url, headers=headers)
        resp.raise_for_status()
        parsed = parse_pwr_academic_html(resp.text)
        parsed["source_url"] = url
        return parsed
