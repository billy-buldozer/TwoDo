import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Calendar as CalendarIcon,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  GraduationCap,
  Link2,
  MapPin,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { authApi, calendarApi, pwrApi } from '../lib/api';
import { formatTimeLocal, getPwrWeekForDate, getPwrWeekInfo, toLocalDateISO } from '../lib/pastels';
import type { CalendarEvent, CoupleSettings, IcsImportResult, PwrItem, PwrKind, Visibility } from '../types';
import { ViewHeader } from './PlanawayUI';

interface PwrHubViewProps {
  listTitle?: string;
  savedUsosUrl?: string;
  items: PwrItem[];
  couple: CoupleSettings;
  onCoupleUpdated: (couple: CoupleSettings) => void;
  onRefresh: () => void;
  onBack: () => void;
  onEditList?: () => void;
}

const PWR_KINDS: Record<PwrKind, { label: string; emoji: string }> = {
  exam: { label: 'Egzamin', emoji: '📝' },
  colloquium: { label: 'Kolokwium', emoji: '📐' },
  lab: { label: 'Laboratorium', emoji: '🧪' },
  project: { label: 'Projekt', emoji: '💻' },
};

function formatCountdown(daysLeft: number): { label: string; tone: string } {
  if (daysLeft < 0) return { label: `${Math.abs(daysLeft)}d temu`, tone: 'bg-slate-100 text-slate-500' };
  if (daysLeft === 0) return { label: 'DZIŚ!', tone: 'bg-rose-100 text-rose-600' };
  if (daysLeft === 1) return { label: 'JUTRO!', tone: 'bg-amber-100 text-amber-700' };
  if (daysLeft <= 7) return { label: `Za ${daysLeft} dni`, tone: 'bg-[#DCE8FD] text-[#2554D6]' };
  return { label: `Za ${daysLeft} dni`, tone: 'bg-[#EBF2FF] text-[#3B6EF6]' };
}

function getUsosClassBadge(title: string): { code: string; label: string; bg: string; fg: string } | null {
  const m = title.match(/^([WCLPS])\s*[-–]/i);
  if (!m) return null;
  const code = m[1].toUpperCase();
  if (code === 'W') return { code: 'W', label: 'Wykład', bg: 'bg-[#DCE8FD]', fg: 'text-[#2554D6]' };
  if (code === 'L') return { code: 'L', label: 'Lab', bg: 'bg-emerald-100', fg: 'text-emerald-700' };
  if (code === 'P') return { code: 'P', label: 'Projekt', bg: 'bg-purple-100', fg: 'text-purple-700' };
  if (code === 'C') return { code: 'C', label: 'Ćwiczenia', bg: 'bg-amber-100', fg: 'text-amber-700' };
  if (code === 'S') return { code: 'S', label: 'Seminarium', bg: 'bg-rose-100', fg: 'text-rose-700' };
  return null;
}

function getMondayOfWeek(anchorISO: string): Date {
  const d = new Date(`${anchorISO}T12:00:00`);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

export function PwrHubView({
  listTitle,
  savedUsosUrl = '',
  items,
  couple,
  onCoupleUpdated,
  onRefresh,
  onBack,
  onEditList,
}: PwrHubViewProps) {
  const todayISO = toLocalDateISO();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [subTab, setSubTab] = useState<'schedule' | 'deadlines' | 'sync'>('schedule');

  // Schedule state (live PWr timetable from CalendarEvents with category === 'pwr')
  const [pwrEvents, setPwrEvents] = useState<CalendarEvent[]>([]);
  const [parityView, setParityView] = useState<'week' | 'TN' | 'TP'>('week');
  const [weekAnchorISO, setWeekAnchorISO] = useState(todayISO);
  const [didAutoJump, setDidAutoJump] = useState(false);

  // USOS import state
  const [icsUrl, setIcsUrl] = useState(savedUsosUrl);
  const [icsVis, setIcsVis] = useState<Visibility>('private');
  const [icsBusy, setIcsBusy] = useState(false);
  const [icsResult, setIcsResult] = useState<IcsImportResult | null>(null);
  const [icsError, setIcsError] = useState<string | null>(null);

  // Add deadline modal
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [course, setCourse] = useState('');
  const [kind, setKind] = useState<PwrKind>('exam');
  const [dueDate, setDueDate] = useState(todayISO);
  const [dueTime, setDueTime] = useState('09:00');
  const [location, setLocation] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('private');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (savedUsosUrl && !icsUrl) setIcsUrl(savedUsosUrl);
  }, [savedUsosUrl, icsUrl]);

  const loadTimetable = useCallback(async () => {
    try {
      const start = toLocalDateISO(new Date(Date.now() - 14 * 86400000));
      const end = toLocalDateISO(new Date(Date.now() + 90 * 86400000));
      const all = await calendarApi.list(start, end);
      const onlyPwr = all
        .filter((e) => e.category === 'pwr')
        .sort((a, b) => a.start_at.localeCompare(b.start_at));
      setPwrEvents(onlyPwr);
    } catch {
      // ignore transient error
    }
  }, []);

  useEffect(() => {
    loadTimetable();
  }, [loadTimetable]);

  // If current week has 0 classes (e.g., holiday break!) but there are upcoming classes later, jump to that week automatically once!
  useEffect(() => {
    if (didAutoJump || pwrEvents.length === 0) return;
    const mon = getMondayOfWeek(weekAnchorISO);
    const sun = new Date(mon);
    sun.setDate(mon.getDate() + 6);
    const monISO = toLocalDateISO(mon);
    const sunISO = toLocalDateISO(sun);
    const hasInCurrent = pwrEvents.some((ev) => {
      const d = ev.occurrence_date ?? toLocalDateISO(new Date(ev.start_at));
      return d >= monISO && d <= sunISO;
    });
    if (!hasInCurrent) {
      const nextUpcoming = pwrEvents.find((ev) => {
        const d = ev.occurrence_date ?? toLocalDateISO(new Date(ev.start_at));
        return d >= todayISO;
      });
      if (nextUpcoming) {
        const nextDate = nextUpcoming.occurrence_date ?? toLocalDateISO(new Date(nextUpcoming.start_at));
        setWeekAnchorISO(nextDate);
      }
    }
    setDidAutoJump(true);
  }, [pwrEvents, didAutoJump, weekAnchorISO, todayISO]);

  const weekRange = useMemo(() => {
    const mon = getMondayOfWeek(weekAnchorISO);
    const sun = new Date(mon);
    sun.setDate(mon.getDate() + 6);
    const weekInfo = getPwrWeekInfo(mon, couple.pwr_semester_start, couple.pwr_odd_week_first);
    const fmt = (d: Date) =>
      new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short' }).format(d);
    return {
      monISO: toLocalDateISO(mon),
      sunISO: toLocalDateISO(sun),
      label: `${fmt(mon)} – ${fmt(sun)}`,
      pwrWeek: weekInfo.code,
      weekNumber: weekInfo.weekNumber,
    };
  }, [weekAnchorISO, couple.pwr_semester_start, couple.pwr_odd_week_first]);

  // Compute TN / TP parity membership for every (weekday, startTime, title) slot
  const paritySlots = useMemo(() => {
    const bySlot = new Map<
      string,
      {
        weekday: number; // 0 = Mon .. 6 = Sun
        startTime: string;
        endTime: string;
        title: string;
        location: string | null;
        inTN: boolean;
        inTP: boolean;
      }
    >();

    for (const ev of pwrEvents) {
      const dateIso = ev.occurrence_date ?? toLocalDateISO(new Date(ev.start_at));
      const d = new Date(`${dateIso}T12:00:00`);
      const weekday = (d.getDay() + 6) % 7;
      const startTime = formatTimeLocal(ev.start_at);
      const endTime = formatTimeLocal(ev.end_at);
      const code = getPwrWeekForDate(d, couple.pwr_semester_start, couple.pwr_odd_week_first);
      const key = `${weekday}|${startTime}|${ev.title}`;
      const existing = bySlot.get(key);
      if (existing) {
        if (code === 'TN') existing.inTN = true;
        else existing.inTP = true;
        if (!existing.location && ev.location) existing.location = ev.location;
      } else {
        bySlot.set(key, {
          weekday,
          startTime,
          endTime,
          title: ev.title,
          location: ev.location,
          inTN: code === 'TN',
          inTP: code === 'TP',
        });
      }
    }
    return Array.from(bySlot.values()).sort(
      (a, b) => a.weekday - b.weekday || a.startTime.localeCompare(b.startTime),
    );
  }, [pwrEvents, couple.pwr_semester_start, couple.pwr_odd_week_first]);

  const parityGrouped = useMemo(() => {
    if (parityView === 'week') return [];
    const WEEKDAY_NAMES = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'];
    const filtered = paritySlots.filter((s) => (parityView === 'TN' ? s.inTN : s.inTP));
    const map: Record<number, typeof filtered> = {};
    for (const slot of filtered) {
      if (!map[slot.weekday]) map[slot.weekday] = [];
      map[slot.weekday].push(slot);
    }
    return Object.entries(map)
      .sort(([a], [b]) => Number(a) - Number(b))
      .map(([wd, slots]) => ({ dayName: WEEKDAY_NAMES[Number(wd)], slots }));
  }, [paritySlots, parityView]);

  const slotParityTag = useCallback(
    (ev: CalendarEvent): 'TN+TP' | 'TN' | 'TP' => {
      const dateIso = ev.occurrence_date ?? toLocalDateISO(new Date(ev.start_at));
      const weekday = (new Date(`${dateIso}T12:00:00`).getDay() + 6) % 7;
      const startTime = formatTimeLocal(ev.start_at);
      const found = paritySlots.find(
        (s) => s.weekday === weekday && s.startTime === startTime && s.title === ev.title,
      );
      if (!found) return getPwrWeekForDate(new Date(`${dateIso}T12:00:00`), couple.pwr_semester_start, couple.pwr_odd_week_first);
      if (found.inTN && found.inTP) return 'TN+TP';
      return found.inTN ? 'TN' : 'TP';
    },
    [paritySlots, couple.pwr_semester_start, couple.pwr_odd_week_first],
  );

  const weekClassesByDay = useMemo(() => {
    const map: Record<string, CalendarEvent[]> = {};
    for (const ev of pwrEvents) {
      const d = ev.occurrence_date ?? toLocalDateISO(new Date(ev.start_at));
      if (d >= weekRange.monISO && d <= weekRange.sunISO) {
        if (!map[d]) map[d] = [];
        map[d].push(ev);
      }
    }
    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
  }, [pwrEvents, weekRange]);

  const shiftWeek = (deltaWeeks: number) => {
    const d = new Date(`${weekAnchorISO}T12:00:00`);
    d.setDate(d.getDate() + deltaWeeks * 7);
    setWeekAnchorISO(toLocalDateISO(d));
  };

  const currentWeekInfo = getPwrWeekInfo(
    new Date(),
    couple.pwr_semester_start,
    couple.pwr_odd_week_first,
  );
  const currentWeek = currentWeekInfo.code;

  const handleSemesterStartChange = async (newDate: string) => {
    if (!newDate) return;
    const updated = await authApi.updateCouple({
      pwr_semester_start: newDate,
      pwr_odd_week_first: true,
    });
    onCoupleUpdated(updated);
  };

  const handleFlipParity = async () => {
    const updated = await authApi.updateCouple({
      pwr_odd_week_first: !couple.pwr_odd_week_first,
    });
    onCoupleUpdated(updated);
  };

  const handleImportUrl = async (e: FormEvent) => {
    e.preventDefault();
    if (!icsUrl.trim()) return;
    setIcsBusy(true);
    setIcsError(null);
    setIcsResult(null);
    try {
      const res = await pwrApi.importIcsUrl(icsUrl.trim(), icsVis, 'sky');
      setIcsResult(res);
      setDidAutoJump(false);
      await loadTimetable();
      onRefresh();
    } catch (err) {
      setIcsError(err instanceof Error ? err.message : 'Nie udało się pobrać planu z linku USOS.');
    } finally {
      setIcsBusy(false);
    }
  };

  const handleQuickResync = async () => {
    if (!icsUrl.trim()) {
      setSubTab('sync');
      return;
    }
    setIcsBusy(true);
    try {
      await pwrApi.importIcsUrl(icsUrl.trim(), icsVis, 'sky');
      await loadTimetable();
      onRefresh();
    } finally {
      setIcsBusy(false);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIcsBusy(true);
    setIcsError(null);
    setIcsResult(null);
    try {
      const text = await file.text();
      const res = await pwrApi.importIcs(text, icsVis, 'sky');
      setIcsResult(res);
      setDidAutoJump(false);
      await loadTimetable();
      onRefresh();
    } catch (err) {
      setIcsError(err instanceof Error ? err.message : 'Nie udało się zaimportować pliku .ics.');
    } finally {
      setIcsBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleClearImported = async () => {
    setIcsBusy(true);
    try {
      await pwrApi.clearImported();
      setIcsResult(null);
      await loadTimetable();
      onRefresh();
    } finally {
      setIcsBusy(false);
    }
  };

  const handleCreateItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      const dt = new Date(`${dueDate}T${dueTime}:00`);
      await pwrApi.createItem({
        title: title.trim(),
        course: course.trim() || 'PWr',
        kind,
        due_at: dt.toISOString(),
        location: location.trim() || null,
        color: 'sky',
        visibility,
      });
      setTitle('');
      setCourse('');
      setLocation('');
      setModalOpen(false);
      onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const openItems = items.filter((i) => !i.completed);
  const doneItems = items.filter((i) => i.completed);

  return (
    <div className="space-y-4 pb-16 animate-fade-up">
      <ViewHeader
        title={listTitle || 'Strefa PWr'}
        onBack={onBack}
        right={
          <>
            <button
              onClick={() => setModalOpen(true)}
              className="h-9 px-3 rounded-full bg-[#3B6EF6] text-white text-xs font-semibold inline-flex items-center gap-1 shadow-sm cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Termin
            </button>
            {onEditList && (
              <button onClick={onEditList} className="ios-circle-btn" title="Ustawienia listy">
                <MoreHorizontal className="w-5 h-5" />
              </button>
            )}
          </>
        }
      />

      {/* TP / TN Compact Banner with editable Semester Start (Week 1 = TN) */}
      <section className="ios-card rounded-[24px] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#3B6EF6]">
              Politechnika Wrocławska • Tydzień {currentWeekInfo.weekNumber > 0 ? currentWeekInfo.weekNumber : 1}
            </p>
            <p className="text-base font-bold text-[#111827] mt-0.5 flex items-center gap-2">
              <span>{currentWeek === 'TN' ? 'Tydzień Nieparzysty' : 'Tydzień Parzysty'}</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${
                  currentWeek === 'TN'
                    ? 'bg-[#DCE8FD] text-[#2554D6]'
                    : 'bg-purple-100 text-purple-700'
                }`}
              >
                {currentWeek}
              </span>
            </p>
          </div>

          <button
            onClick={handleFlipParity}
            title="Przełącz parzystość (np. po dniach rektorskich)"
            className="px-3 py-1.5 rounded-full bg-[#EBF2FF] text-xs font-semibold text-[#3B6EF6] inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3 h-3" />
            {currentWeek === 'TN' ? 'Na TP' : 'Na TN'}
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100 text-[11px]">
          <span className="text-[#6B7280] font-medium">Start semestru (tydzień 1 = TN):</span>
          <input
            type="date"
            value={couple.pwr_semester_start}
            onChange={(e) => handleSemesterStartChange(e.target.value)}
            className="px-2.5 py-1 rounded-full bg-[#F4F6FA] text-xs font-semibold text-[#111827]"
          />
        </div>
      </section>

      {/* Planaway Segmented Switcher: Plan zajęć | Egzaminy | USOS Sync */}
      <div className="p-1 rounded-full bg-[#EBEEF5] grid grid-cols-3 gap-1">
        <button
          onClick={() => setSubTab('schedule')}
          className={`py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
            subTab === 'schedule' ? 'bg-white text-[#111827] shadow-sm' : 'text-[#6B7280]'
          }`}
        >
          Plan ({pwrEvents.length})
        </button>
        <button
          onClick={() => setSubTab('deadlines')}
          className={`py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
            subTab === 'deadlines' ? 'bg-white text-[#111827] shadow-sm' : 'text-[#6B7280]'
          }`}
        >
          Terminy ({openItems.length})
        </button>
        <button
          onClick={() => setSubTab('sync')}
          className={`py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
            subTab === 'sync' ? 'bg-white text-[#111827] shadow-sm' : 'text-[#6B7280]'
          }`}
        >
          USOS Sync
        </button>
      </div>

      {/* ─── TAB 1: TIMETABLE (PLAN ZAJĘĆ USOS z podziałem na TN / TP!) ─── */}
      {subTab === 'schedule' && (
        <section className="space-y-3.5">
          {/* TN / TP / Kalendarz Parity Switcher */}
          <div className="flex items-center gap-1.5">
            {([
              ['week', 'Kalendarz'],
              ['TN', 'TN • Nieparzysty'],
              ['TP', 'TP • Parzysty'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setParityView(key)}
                className={`flex-1 py-2 px-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  parityView === key
                    ? key === 'TP'
                      ? 'bg-purple-100 text-purple-700 ring-1 ring-purple-300'
                      : 'bg-[#DCE8FD] text-[#2554D6] ring-1 ring-[#3B6EF6]/30'
                    : 'bg-white text-[#6B7280] border border-slate-200/70'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {pwrEvents.length === 0 ? (
            <div className="ios-card rounded-[26px] p-7 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-full bg-[#EBF2FF] text-[#3B6EF6] flex items-center justify-center">
                <CalendarIcon className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-[#111827]">Nie masz jeszcze wgranego planu zajęć</p>
                <p className="text-xs text-[#6B7280]">
                  Wklej swój link iCal z USOS PWr, a wszystkie zajęcia podzielą się automatycznie na tygodnie TN i TP!
                </p>
              </div>
              <button
                onClick={() => setSubTab('sync')}
                className="px-5 py-2.5 rounded-full bg-[#3B6EF6] text-white text-xs font-semibold shadow-sm cursor-pointer"
              >
                Podłącz link USOS PWr 🔗
              </button>
            </div>
          ) : parityView !== 'week' ? (
            /* DEDICATED TN OR TP CANONICAL TIMETABLE */
            <div className="space-y-4">
              <div
                className={`rounded-[20px] px-4 py-3 flex items-center justify-between ${
                  parityView === 'TN' ? 'bg-[#EBF2FF] text-[#2554D6]' : 'bg-purple-50 text-purple-700'
                }`}
              >
                <div>
                  <p className="text-sm font-bold">
                    {parityView === 'TN' ? 'Tydzień Nieparzysty (TN)' : 'Tydzień Parzysty (TP)'}
                  </p>
                  <p className="text-[11px] opacity-80">
                    {parityView === 'TN'
                      ? 'Tydzień początkowy semestru (1., 3., 5., ...)'
                      : 'Drugi i każdy kolejny parzysty tydzień (2., 4., 6., ...)'}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-white/90 text-xs font-extrabold">
                  {parityGrouped.reduce((a, g) => a + g.slots.length, 0)} zajęć
                </span>
              </div>

              {parityGrouped.length === 0 ? (
                <div className="ios-card rounded-[24px] p-7 text-center space-y-1.5">
                  <p className="text-sm font-bold text-[#111827]">Brak zajęć dla tygodnia {parityView}</p>
                  <p className="text-xs text-[#6B7280]">
                    Sprawdź datę startu semestru powyżej lub odśwież synchronizację z USOS.
                  </p>
                </div>
              ) : (
                parityGrouped.map((grp) => (
                  <div key={grp.dayName} className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <p className="text-xs font-bold text-[#6B7280]">{grp.dayName}</p>
                      <span className="text-[11px] font-medium text-[#9CA3AF]">{grp.slots.length}</span>
                    </div>
                    <div className="space-y-2">
                      {grp.slots.map((slot, idx) => {
                        const badge = getUsosClassBadge(slot.title);
                        const cleanTitle = badge ? slot.title.replace(/^[WCLPS]\s*[-–]\s*/i, '') : slot.title;
                        const onlyThisParity = !(slot.inTN && slot.inTP);
                        return (
                          <div
                            key={`${slot.startTime}-${slot.title}-${idx}`}
                            className="ios-card rounded-[20px] p-3.5 flex items-start gap-3"
                          >
                            <div className="w-14 shrink-0 text-right pt-0.5">
                              <p className="text-xs font-extrabold text-[#3B6EF6]">{slot.startTime}</p>
                              <p className="text-[11px] font-medium text-[#9CA3AF]">{slot.endTime}</p>
                            </div>
                            <div
                              className={`w-[3px] self-stretch rounded-full shrink-0 ${
                                parityView === 'TP' ? 'bg-purple-200' : 'bg-[#DCE8FD]'
                              }`}
                            />
                            <div className="flex-1 min-w-0 space-y-1">
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-[14px] font-bold text-[#111827] leading-snug">
                                  {cleanTitle}
                                </p>
                                <div className="flex items-center gap-1 shrink-0">
                                  {onlyThisParity && (
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                        parityView === 'TN'
                                          ? 'bg-[#DCE8FD] text-[#2554D6]'
                                          : 'bg-purple-100 text-purple-700'
                                      }`}
                                    >
                                      Tylko {parityView}
                                    </span>
                                  )}
                                  {badge && (
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${badge.bg} ${badge.fg}`}
                                    >
                                      {badge.label}
                                    </span>
                                  )}
                                </div>
                              </div>
                              {slot.location && (
                                <p className="text-xs font-medium text-[#6B7280] inline-flex items-center gap-1">
                                  <MapPin className="w-3.5 h-3.5 text-[#3B6EF6]/70 shrink-0" />
                                  <span className="truncate">{slot.location}</span>
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : (
            /* CALENDAR WEEK-BY-WEEK VIEW */
            <>
              <div className="ios-card rounded-[22px] px-3.5 py-2.5 flex items-center justify-between gap-2">
                <button
                  onClick={() => shiftWeek(-1)}
                  className="w-8 h-8 rounded-full bg-[#F4F6FA] text-[#3B6EF6] flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="text-center">
                  <p className="text-sm font-bold text-[#111827]">{weekRange.label}</p>
                  <p className="text-[11px] font-semibold flex items-center justify-center gap-1.5 mt-0.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                        weekRange.pwrWeek === 'TN'
                          ? 'bg-[#DCE8FD] text-[#2554D6]'
                          : 'bg-purple-100 text-purple-700'
                      }`}
                    >
                      {weekRange.pwrWeek === 'TN' ? 'TN • Nieparzysty' : 'TP • Parzysty'}
                    </span>
                    <span className="text-[#6B7280]">
                      • {weekClassesByDay.reduce((a, [, evs]) => a + evs.length, 0)} zajęć
                    </span>
                  </p>
                </div>
                <button
                  onClick={() => shiftWeek(1)}
                  className="w-8 h-8 rounded-full bg-[#F4F6FA] text-[#3B6EF6] flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {weekClassesByDay.length === 0 ? (
                <div className="ios-card rounded-[24px] p-7 text-center space-y-2.5">
                  <p className="text-sm font-bold text-[#111827]">Brak zajęć w tym tygodniu 🎉</p>
                  <p className="text-xs text-[#6B7280]">Przełącz strzałkami lub przejdź do najbliższych zajęć.</p>
                  <button
                    onClick={() => {
                      const next = pwrEvents.find(
                        (ev) => (ev.occurrence_date ?? toLocalDateISO(new Date(ev.start_at))) >= todayISO,
                      );
                      if (next) setWeekAnchorISO(next.occurrence_date ?? toLocalDateISO(new Date(next.start_at)));
                    }}
                    className="px-4 py-2 rounded-full bg-[#EBF2FF] text-[#3B6EF6] text-xs font-semibold cursor-pointer"
                  >
                    Przejdź do najbliższych zajęć →
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {weekClassesByDay.map(([dateISO, dayEvents]) => {
                    const dayTitle = new Intl.DateTimeFormat('pl-PL', {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                    }).format(new Date(`${dateISO}T12:00:00`));
                    const isToday = dateISO === todayISO;

                    return (
                      <div key={dateISO} className="space-y-2">
                        <div className="flex items-center justify-between px-1">
                          <p className={`text-xs font-bold capitalize ${isToday ? 'text-[#3B6EF6]' : 'text-[#6B7280]'}`}>
                            {isToday ? `Dziś • ${dayTitle}` : dayTitle}
                          </p>
                          <span className="text-[11px] font-medium text-[#9CA3AF]">
                            {dayEvents.length} {dayEvents.length === 1 ? 'zajęcia' : 'zajęć'}
                          </span>
                        </div>

                        <div className="space-y-2">
                          {dayEvents.map((ev, idx) => {
                            const badge = getUsosClassBadge(ev.title);
                            const cleanTitle = badge ? ev.title.replace(/^[WCLPS]\s*[-–]\s*/i, '') : ev.title;
                            const parityTag = slotParityTag(ev);
                            return (
                              <div
                                key={`${ev.id}-${idx}`}
                                className="ios-card rounded-[20px] p-3.5 flex items-start gap-3"
                              >
                                <div className="w-14 shrink-0 text-right pt-0.5">
                                  <p className="text-xs font-extrabold text-[#3B6EF6]">
                                    {formatTimeLocal(ev.start_at)}
                                  </p>
                                  <p className="text-[11px] font-medium text-[#9CA3AF]">
                                    {formatTimeLocal(ev.end_at)}
                                  </p>
                                </div>

                                <div
                                  className={`w-[3px] self-stretch rounded-full shrink-0 ${
                                    weekRange.pwrWeek === 'TP' ? 'bg-purple-200' : 'bg-[#DCE8FD]'
                                  }`}
                                />

                                <div className="flex-1 min-w-0 space-y-1">
                                  <div className="flex items-start justify-between gap-2">
                                    <p className="text-[14px] font-bold text-[#111827] leading-snug">
                                      {cleanTitle}
                                    </p>
                                    <div className="flex items-center gap-1 shrink-0">
                                      {parityTag !== 'TN+TP' && (
                                        <span
                                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                            parityTag === 'TN'
                                              ? 'bg-[#DCE8FD] text-[#2554D6]'
                                              : 'bg-purple-100 text-purple-700'
                                          }`}
                                        >
                                          {parityTag}
                                        </span>
                                      )}
                                      {badge && (
                                        <span
                                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${badge.bg} ${badge.fg}`}
                                        >
                                          {badge.label}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  {ev.location && (
                                    <p className="text-xs font-medium text-[#6B7280] inline-flex items-center gap-1">
                                      <MapPin className="w-3.5 h-3.5 text-[#3B6EF6]/70 shrink-0" />
                                      <span className="truncate">{ev.location}</span>
                                    </p>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  <div className="flex justify-center pt-1">
                    <button
                      onClick={handleQuickResync}
                      disabled={icsBusy}
                      className="px-4 py-2 rounded-full bg-[#F4F6FA] text-xs font-semibold text-[#6B7280] hover:text-[#3B6EF6] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${icsBusy ? 'animate-spin' : ''}`} />
                      {icsBusy ? 'Odświeżanie...' : 'Odśwież plan z USOS'}
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* ─── TAB 2: EXAMS, LABS & PROJECTS DEADLINES ─── */}
      {subTab === 'deadlines' && (
        <section className="space-y-2.5">
          <h3 className="font-bold text-sm text-[#111827] flex items-center gap-1.5 px-1">
            <GraduationCap className="w-4 h-4 text-[#3B6EF6]" />
            Egzaminy, Laby i Projekty ({openItems.length})
          </h3>

          {openItems.length === 0 ? (
            <div className="ios-card rounded-[24px] p-6 text-center space-y-1">
              <p className="text-sm font-semibold text-[#374151]">Brak nadchodzących deadlinów</p>
              <p className="text-xs text-[#9CA3AF]">Dodaj egzaminy lub projekty przyciskiem „+ Termin”.</p>
            </div>
          ) : (
            openItems.map((item) => {
              const kindInfo = PWR_KINDS[item.kind] ?? PWR_KINDS.exam;
              const cd = formatCountdown(item.days_left);
              const dueFormatted = new Date(item.due_at).toLocaleString('pl-PL', {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              });

              return (
                <div key={item.id} className="ios-card rounded-[22px] p-4 flex items-start gap-3">
                  <button
                    onClick={() => pwrApi.updateItem(item.id, { completed: true }).then(onRefresh)}
                    className="mt-0.5 w-6 h-6 rounded-full border-2 border-[#3B6EF6]/60 bg-white shrink-0 cursor-pointer"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-sm text-[#111827]">{item.title}</p>
                        <p className="text-xs text-[#6B7280]">{item.course}</p>
                      </div>
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${cd.tone}`}>
                        {cd.label}
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5 flex-wrap mt-2 text-[11px] text-[#6B7280]">
                      <span className="px-2 py-0.5 rounded-full bg-[#F4F6FA] font-semibold">
                        {kindInfo.emoji} {kindInfo.label}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {dueFormatted}
                      </span>
                      {item.location && (
                        <span className="inline-flex items-center gap-0.5">
                          <MapPin className="w-3 h-3" /> {item.location}
                        </span>
                      )}
                      <button
                        onClick={() => pwrApi.removeItem(item.id).then(onRefresh)}
                        className="ml-auto text-[#CBD5E1] hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}

          {doneItems.length > 0 && (
            <div className="ios-inset rounded-[20px] p-3.5 space-y-1.5">
              <p className="text-xs font-semibold text-[#3B6EF6]">Zaliczone ({doneItems.length})</p>
              {doneItems.map((item) => (
                <div key={item.id} className="flex items-center gap-2.5 opacity-75">
                  <button
                    onClick={() => pwrApi.updateItem(item.id, { completed: false }).then(onRefresh)}
                    className="w-5 h-5 rounded-full bg-[#3B6EF6] text-white flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Check className="w-3 h-3 stroke-[3]" />
                  </button>
                  <span className="flex-1 text-xs line-through text-[#6B7280]">
                    {item.title} ({item.course})
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ─── TAB 3: USOS LINK & ICS IMPORTER ─── */}
      {subTab === 'sync' && (
        <section className="ios-card rounded-[26px] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[#EBF2FF] text-[#3B6EF6] flex items-center justify-center">
                <CalendarPlus className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-[#111827]">Synchronizacja planu USOS PWr</h3>
                <p className="text-[11px] text-[#6B7280]">Wklej link iCal z USOS → prosto do Planu i Kalendarza</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIcsVis((v) => (v === 'private' ? 'shared' : 'private'))}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                icsVis === 'shared' ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-[#F4F6FA] text-[#374151]'
              }`}
            >
              {icsVis === 'shared' ? '💕 Wspólne' : '🔒 Prywatne'}
            </button>
          </div>

          <form onSubmit={handleImportUrl} className="space-y-2">
            <div className="relative">
              <Link2 className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="url"
                value={icsUrl}
                onChange={(e) => setIcsUrl(e.target.value)}
                placeholder="https://apps.usos.pwr.edu.pl/services/tt/upcoming_ical?..."
                className="w-full pl-9 pr-3 py-2.5 rounded-2xl bg-[#F6F7FB] border border-slate-200/70 text-xs font-medium text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#3B6EF6]/25 focus:bg-white"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={icsBusy || !icsUrl.trim()}
                className="flex-1 py-3 rounded-full bg-[#3B6EF6] text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${icsBusy ? 'animate-spin' : ''}`} />
                {icsBusy ? 'Pobieranie z USOS...' : savedUsosUrl ? 'Synchronizuj plan z USOS' : 'Importuj z linku USOS'}
              </button>
              <button
                type="button"
                disabled={icsBusy}
                onClick={handleClearImported}
                className="px-4 py-3 rounded-full bg-[#F2F4F8] text-[#6B7280] hover:text-rose-500 text-xs font-semibold cursor-pointer"
              >
                Wyczyść
              </button>
            </div>
          </form>

          <input
            ref={fileInputRef}
            type="file"
            accept=".ics,text/calendar"
            onChange={handleFileChange}
            className="hidden"
          />

          <button
            type="button"
            disabled={icsBusy}
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-2 rounded-full bg-[#F4F6FA] text-[#6B7280] hover:text-[#3B6EF6] font-semibold text-[11px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Lub wgraj lokalny plik .ics
          </button>

          {icsResult && (
            <div className="rounded-2xl bg-[#EBF2FF] p-3 text-xs font-semibold text-[#2554D6] space-y-2">
              <p>
                ✓ Zaimportowano {icsResult.imported} zajęć (duplikaty: {icsResult.skipped_duplicates})
              </p>
              <button
                type="button"
                onClick={() => setSubTab('schedule')}
                className="px-3.5 py-1.5 rounded-full bg-[#3B6EF6] text-white text-xs font-semibold cursor-pointer"
              >
                Zobacz swój plan zajęć →
              </button>
            </div>
          )}
          {icsError && (
            <div className="rounded-2xl bg-rose-50 p-3 text-xs font-semibold text-rose-600">{icsError}</div>
          )}
        </section>
      )}

      {/* ADD DEADLINE MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4 pt-safe pb-safe">
          <form
            onSubmit={handleCreateItem}
            className="w-full max-w-md rounded-[30px] bg-[#F6F7FB] shadow-2xl max-h-[84dvh] flex flex-col overflow-hidden"
          >
            <div className="px-4 pt-4 pb-3 flex items-center justify-between shrink-0 border-b border-slate-200/50">
              <button type="button" onClick={() => setModalOpen(false)} className="ios-circle-btn">
                <X className="w-4 h-4" />
              </button>
              <h3 className="text-[16px] font-bold text-[#111827]">Nowy termin PWr</h3>
              <button
                type="submit"
                disabled={busy}
                className="w-9 h-9 rounded-full bg-[#3B6EF6] text-white flex items-center justify-center shadow-md cursor-pointer"
              >
                <Check className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>

            <div className="p-4 space-y-3.5 overflow-y-auto flex-1">
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Np. Egzamin pisemny, Oddanie projektu..."
                required
                className="w-full px-4 py-3 rounded-[18px] bg-white border border-[#DCE8FD] text-sm font-semibold"
              />
              <input
                value={course}
                onChange={(e) => setCourse(e.target.value)}
                placeholder="Przedmiot (np. Systemy Operacyjne)"
                className="w-full px-4 py-2.5 rounded-[18px] bg-white text-xs font-semibold"
              />
              <div className="flex items-center gap-1.5 flex-wrap">
                {(Object.keys(PWR_KINDS) as PwrKind[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setKind(k)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                      kind === k ? 'bg-[#3B6EF6] text-white' : 'bg-white text-[#374151]'
                    }`}
                  >
                    {PWR_KINDS[k].emoji} {PWR_KINDS[k].label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  required
                  className="px-3 py-2.5 rounded-2xl bg-white text-xs font-semibold"
                />
                <input
                  type="time"
                  value={dueTime}
                  onChange={(e) => setDueTime(e.target.value)}
                  className="px-3 py-2.5 rounded-2xl bg-white text-xs font-semibold"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Sala (np. C-13 s. 2.15)"
                  className="px-3 py-2.5 rounded-2xl bg-white text-xs"
                />
                <button
                  type="button"
                  onClick={() => setVisibility((v) => (v === 'private' ? 'shared' : 'private'))}
                  className={`rounded-2xl text-xs font-semibold cursor-pointer ${
                    visibility === 'shared' ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-white text-[#374151]'
                  }`}
                >
                  {visibility === 'shared' ? '💕 Wspólne' : '🔒 Prywatne'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
