import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeftRight,
  Calendar as CalendarIcon,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  GraduationCap,
  Link2,
  MapPin,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { authApi, calendarApi, pwrApi } from '../lib/api';
import { formatTimeLocal, getPwrWeekForDate, getPwrWeekInfo, toLocalDateISO } from '../lib/pastels';
import type {
  CalendarEvent,
  CoupleSettings,
  IcsImportResult,
  PwrAcademicCalendar,
  PwrItem,
  PwrKind,
  Visibility,
} from '../types';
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

const WEEKDAY_NAMES = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'];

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
  const [subTab, setSubTab] = useState<'schedule' | 'academic' | 'deadlines' | 'sync'>('schedule');

  // Schedule & Official Academic Calendar state
  const [pwrEvents, setPwrEvents] = useState<CalendarEvent[]>([]);
  const [academicCal, setAcademicCal] = useState<PwrAcademicCalendar | null>(null);
  const [acadBusy, setAcadBusy] = useState(false);
  const [acadError, setAcadError] = useState<string | null>(null);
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

  const loadTimetableAndAcademic = useCallback(async () => {
    try {
      const start = toLocalDateISO(new Date(Date.now() - 14 * 86400000));
      const end = toLocalDateISO(new Date(Date.now() + 90 * 86400000));
      const [all, acad] = await Promise.all([
        calendarApi.list(start, end),
        pwrApi.getAcademicCalendar(),
      ]);
      const onlyPwr = all
        .filter((e) => e.category === 'pwr')
        .sort((a, b) => a.start_at.localeCompare(b.start_at));
      setPwrEvents(onlyPwr);
      setAcademicCal(acad);
    } catch {
      // ignore transient error
    }
  }, []);

  useEffect(() => {
    loadTimetableAndAcademic();
  }, [loadTimetableAndAcademic]);

  const handleSyncAcademicCalendar = async () => {
    setAcadBusy(true);
    setAcadError(null);
    try {
      const synced = await pwrApi.syncAcademicCalendar();
      setAcademicCal(synced);
      // Reload couple settings too in case semester start auto-updated
      const me = await authApi.me();
      onCoupleUpdated(me.couple);
      onRefresh();
    } catch (err) {
      setAcadError(err instanceof Error ? err.message : 'Nie udało się pobrać kalendarza z pwr.edu.pl.');
    } finally {
      setAcadBusy(false);
    }
  };

  // Auto-jump to next upcoming class week once on mount (handy during holiday breaks!)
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
        setWeekAnchorISO(nextUpcoming.occurrence_date ?? toLocalDateISO(new Date(nextUpcoming.start_at)));
      }
    }
    setDidAutoJump(true);
  }, [pwrEvents, didAutoJump, weekAnchorISO, todayISO]);

  // Quick lookup helpers for academic calendar rules
  const swapByDate = useMemo(() => {
    const map: Record<string, PwrAcademicCalendar['swaps'][number]> = {};
    for (const s of academicCal?.swaps ?? []) map[s.date] = s;
    return map;
  }, [academicCal]);

  const getDayOffForDate = useCallback(
    (iso: string) => {
      for (const off of academicCal?.days_off ?? []) {
        if (iso >= off.start_date && iso <= off.end_date) return off;
      }
      return null;
    },
    [academicCal],
  );

  const getMixedWeekForRange = useCallback(
    (monISO: string, sunISO: string) => {
      for (const mw of academicCal?.mixed_weeks ?? []) {
        if (mw.start_date <= sunISO && mw.end_date >= monISO) return mw;
      }
      return null;
    },
    [academicCal],
  );

  // Build canonical TN / TP slots (excluding swapped dates so swapped days don't pollute TN/TP classification!)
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
      const swap = swapByDate[dateIso];
      const d = new Date(`${dateIso}T12:00:00`);
      // If this date was officially swapped in PWr academic calendar, map it back to its true canonical weekday + parity!
      const weekday = swap ? swap.target_weekday : (d.getDay() + 6) % 7;
      const code = swap
        ? swap.target_parity
        : getPwrWeekForDate(d, couple.pwr_semester_start, couple.pwr_odd_week_first);
      const startTime = formatTimeLocal(ev.start_at);
      const endTime = formatTimeLocal(ev.end_at);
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
  }, [pwrEvents, swapByDate, couple.pwr_semester_start, couple.pwr_odd_week_first]);

  const parityGrouped = useMemo(() => {
    if (parityView === 'week') return [];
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

  const weekRange = useMemo(() => {
    const mon = getMondayOfWeek(weekAnchorISO);
    const sun = new Date(mon);
    sun.setDate(mon.getDate() + 6);
    const weekInfo = getPwrWeekInfo(mon, couple.pwr_semester_start, couple.pwr_odd_week_first);
    const fmt = (d: Date) =>
      new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short' }).format(d);
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(mon);
      d.setDate(mon.getDate() + i);
      return toLocalDateISO(d);
    });
    return {
      monISO: toLocalDateISO(mon),
      sunISO: toLocalDateISO(sun),
      days,
      label: `${fmt(mon)} – ${fmt(sun)}`,
      pwrWeek: weekInfo.code,
      weekNumber: weekInfo.weekNumber,
    };
  }, [weekAnchorISO, couple.pwr_semester_start, couple.pwr_odd_week_first]);

  // Build week day rows applying OFFICIAL PWR ACADEMIC CALENDAR swaps & holidays automatically!
  const resolvedWeekDays = useMemo(() => {
    return weekRange.days
      .map((dateISO) => {
        const dayOff = getDayOffForDate(dateISO);
        const swap = swapByDate[dateISO] ?? null;
        const rawEvents = pwrEvents.filter(
          (ev) => (ev.occurrence_date ?? toLocalDateISO(new Date(ev.start_at))) === dateISO,
        );

        let displayItems: {
          key: string;
          startTime: string;
          endTime: string;
          title: string;
          location: string | null;
          parityTag: 'TN+TP' | 'TN' | 'TP';
          fromSwap: boolean;
        }[] = [];

        if (dayOff && dayOff.kind !== 'exam') {
          // Official holiday or break -> no classes
          displayItems = [];
        } else if (swap) {
          // Official PWr day swap! Substitute classes from canonical (target_weekday, target_parity)
          const swappedSlots = paritySlots.filter(
            (s) => s.weekday === swap.target_weekday && (swap.target_parity === 'TN' ? s.inTN : s.inTP),
          );
          if (swappedSlots.length > 0) {
            displayItems = swappedSlots.map((s, idx) => ({
              key: `swap-${dateISO}-${idx}`,
              startTime: s.startTime,
              endTime: s.endTime,
              title: s.title,
              location: s.location,
              parityTag: s.inTN && s.inTP ? 'TN+TP' : s.inTN ? 'TN' : 'TP',
              fromSwap: true,
            }));
          } else {
            displayItems = rawEvents.map((ev, idx) => ({
              key: `raw-${ev.id}-${idx}`,
              startTime: formatTimeLocal(ev.start_at),
              endTime: formatTimeLocal(ev.end_at),
              title: ev.title,
              location: ev.location,
              parityTag: swap.target_parity,
              fromSwap: true,
            }));
          }
        } else {
          const d = new Date(`${dateISO}T12:00:00`);
          const wd = (d.getDay() + 6) % 7;
          const code = getPwrWeekForDate(d, couple.pwr_semester_start, couple.pwr_odd_week_first);
          displayItems = rawEvents.map((ev, idx) => {
            const st = formatTimeLocal(ev.start_at);
            const found = paritySlots.find((s) => s.weekday === wd && s.startTime === st && s.title === ev.title);
            const pTag: 'TN+TP' | 'TN' | 'TP' = found
              ? found.inTN && found.inTP
                ? 'TN+TP'
                : found.inTN
                  ? 'TN'
                  : 'TP'
              : code;
            return {
              key: `raw-${ev.id}-${idx}`,
              startTime: st,
              endTime: formatTimeLocal(ev.end_at),
              title: ev.title,
              location: ev.location,
              parityTag: pTag,
              fromSwap: false,
            };
          });
        }

        return { dateISO, dayOff, swap, displayItems };
      })
      .filter((row) => row.displayItems.length > 0 || row.dayOff !== null || row.swap !== null);
  }, [weekRange.days, getDayOffForDate, swapByDate, pwrEvents, paritySlots, couple.pwr_semester_start, couple.pwr_odd_week_first]);

  const mixedWeekBanner = useMemo(
    () => getMixedWeekForRange(weekRange.monISO, weekRange.sunISO),
    [getMixedWeekForRange, weekRange.monISO, weekRange.sunISO],
  );

  const shiftWeek = (deltaWeeks: number) => {
    const d = new Date(`${weekAnchorISO}T12:00:00`);
    d.setDate(d.getDate() + deltaWeeks * 7);
    setWeekAnchorISO(toLocalDateISO(d));
  };

  const currentWeekInfo = getPwrWeekInfo(new Date(), couple.pwr_semester_start, couple.pwr_odd_week_first);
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
      await loadTimetableAndAcademic();
      onRefresh();
    } catch (err) {
      setIcsError(err instanceof Error ? err.message : 'Nie udało się pobrać planu z linku USOS.');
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
      await loadTimetableAndAcademic();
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
      await loadTimetableAndAcademic();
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

      {/* TP / TN Banner with editable Semester Start (Week 1 = TN) */}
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
                  currentWeek === 'TN' ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-purple-100 text-purple-700'
                }`}
              >
                {currentWeek}
              </span>
            </p>
          </div>

          <button
            onClick={handleFlipParity}
            title="Przełącz parzystość"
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

      {/* 4-way Segmented Switcher: Plan | Akademicki | Terminy | USOS */}
      <div className="p-1 rounded-full bg-[#EBEEF5] grid grid-cols-4 gap-1">
        {([
          ['schedule', 'Plan'],
          ['academic', 'Akademicki'],
          ['deadlines', `Terminy (${openItems.length})`],
          ['sync', 'USOS'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setSubTab(key)}
            className={`py-2 px-1 rounded-full text-[11px] font-semibold transition-all truncate cursor-pointer ${
              subTab === key ? 'bg-white text-[#111827] shadow-sm' : 'text-[#6B7280]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ─── TAB 1: PLAN ZAJĘĆ (TN/TP + AUTOMATIC ACADEMIC SWAPS!) ─── */}
      {subTab === 'schedule' && (
        <section className="space-y-3.5">
          {/* Prompt to sync official PWr academic calendar if not fetched yet */}
          {!academicCal && (
            <button
              onClick={handleSyncAcademicCalendar}
              disabled={acadBusy}
              className="w-full ios-card rounded-[22px] p-3.5 flex items-center justify-between gap-3 text-left border border-[#DCE8FD] cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-[#EBF2FF] text-[#3B6EF6] flex items-center justify-center shrink-0">
                  <ArrowLeftRight className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#111827]">Wczytaj Kalendarz Akademicki PWr</p>
                  <p className="text-[11px] text-[#6B7280] truncate">
                    Automatycznie zamieni dni i oznaczy dni wolne z pwr.edu.pl
                  </p>
                </div>
              </div>
              <span className="px-3 py-1.5 rounded-full bg-[#3B6EF6] text-white text-[11px] font-semibold shrink-0">
                {acadBusy ? 'Pobieram...' : 'Pobierz'}
              </span>
            </button>
          )}

          {/* Kalendarz / TN / TP Switcher */}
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

          {pwrEvents.length === 0 && !academicCal ? (
            <div className="ios-card rounded-[26px] p-7 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-full bg-[#EBF2FF] text-[#3B6EF6] flex items-center justify-center">
                <CalendarIcon className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-[#111827]">Nie masz jeszcze wgranego planu zajęć</p>
                <p className="text-xs text-[#6B7280]">
                  Wklej link iCal z USOS PWr, a zajęcia podzielą się na tygodnie TN/TP i dopasują do zamian z kalendarza PWr!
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
            /* CANONICAL TN OR TP VIEW */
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
                      : 'Tydzień parzysty semestru (2., 4., 6., ...)'}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-white/90 text-xs font-extrabold">
                  {parityGrouped.reduce((a, g) => a + g.slots.length, 0)} zajęć
                </span>
              </div>

              {parityGrouped.length === 0 ? (
                <div className="ios-card rounded-[24px] p-7 text-center text-xs text-[#6B7280]">
                  Brak zajęć dla tygodnia {parityView}.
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
                        const onlyThis = !(slot.inTN && slot.inTP);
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
                                <p className="text-[14px] font-bold text-[#111827] leading-snug">{cleanTitle}</p>
                                <div className="flex items-center gap-1 shrink-0">
                                  {onlyThis && (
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
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${badge.bg} ${badge.fg}`}>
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
            /* WEEK-BY-WEEK VIEW WITH AUTOMATIC OFFICIAL PWR SWAPS & HOLIDAYS! */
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
                      • {resolvedWeekDays.reduce((a, r) => a + r.displayItems.length, 0)} zajęć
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

              {mixedWeekBanner && (
                <div className="rounded-[20px] bg-amber-50 border border-amber-200/70 px-4 py-3 text-xs font-semibold text-amber-800">
                  🔀 {mixedWeekBanner.note}
                </div>
              )}

              {resolvedWeekDays.length === 0 ? (
                <div className="ios-card rounded-[24px] p-7 text-center space-y-2.5">
                  <p className="text-sm font-bold text-[#111827]">Brak zajęć w tym tygodniu 🎉</p>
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
                  {resolvedWeekDays.map(({ dateISO, dayOff, swap, displayItems }) => {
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
                          {displayItems.length > 0 && (
                            <span className="text-[11px] font-medium text-[#9CA3AF]">
                              {displayItems.length} {displayItems.length === 1 ? 'zajęcia' : 'zajęć'}
                            </span>
                          )}
                        </div>

                        {/* Official Holiday / Break / Exam Banner */}
                        {dayOff && (
                          <div
                            className={`rounded-[18px] px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2 ${
                              dayOff.kind === 'exam'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200/60'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200/60'
                            }`}
                          >
                            <span>{dayOff.kind === 'exam' ? '📝' : '🎉'}</span>
                            <span>{dayOff.title}</span>
                          </div>
                        )}

                        {/* Official Day Swap Banner (e.g. "4 I 2027 -> zajęcia jak w poniedziałek parzysty (TP)") */}
                        {swap && (
                          <div className="rounded-[18px] px-3.5 py-2.5 bg-amber-50 border border-amber-200/80 text-xs font-semibold text-amber-900 flex items-center gap-2">
                            <ArrowLeftRight className="w-4 h-4 text-amber-600 shrink-0" />
                            <span>
                              Zamiana PWr: zajęcia jak w{' '}
                              <strong>
                                {WEEKDAY_NAMES[swap.target_weekday].toLowerCase()} ({swap.target_parity})
                              </strong>
                            </span>
                          </div>
                        )}

                        {/* Classes for this day */}
                        {displayItems.length > 0 && (
                          <div className="space-y-2">
                            {displayItems.map((ev) => {
                              const badge = getUsosClassBadge(ev.title);
                              const cleanTitle = badge ? ev.title.replace(/^[WCLPS]\s*[-–]\s*/i, '') : ev.title;
                              return (
                                <div
                                  key={ev.key}
                                  className={`ios-card rounded-[20px] p-3.5 flex items-start gap-3 ${
                                    ev.fromSwap ? 'ring-1 ring-amber-300/70' : ''
                                  }`}
                                >
                                  <div className="w-14 shrink-0 text-right pt-0.5">
                                    <p className="text-xs font-extrabold text-[#3B6EF6]">{ev.startTime}</p>
                                    <p className="text-[11px] font-medium text-[#9CA3AF]">{ev.endTime}</p>
                                  </div>

                                  <div
                                    className={`w-[3px] self-stretch rounded-full shrink-0 ${
                                      ev.fromSwap
                                        ? 'bg-amber-300'
                                        : weekRange.pwrWeek === 'TP'
                                          ? 'bg-purple-200'
                                          : 'bg-[#DCE8FD]'
                                    }`}
                                  />

                                  <div className="flex-1 min-w-0 space-y-1">
                                    <div className="flex items-start justify-between gap-2">
                                      <p className="text-[14px] font-bold text-[#111827] leading-snug">
                                        {cleanTitle}
                                      </p>
                                      <div className="flex items-center gap-1 shrink-0">
                                        {ev.parityTag !== 'TN+TP' && (
                                          <span
                                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                              ev.parityTag === 'TN'
                                                ? 'bg-[#DCE8FD] text-[#2554D6]'
                                                : 'bg-purple-100 text-purple-700'
                                            }`}
                                          >
                                            {ev.parityTag}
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
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* ─── TAB 2: OFFICIAL PWR ACADEMIC CALENDAR (with 1-tap reload!) ─── */}
      {subTab === 'academic' && (
        <section className="space-y-3.5">
          <div className="ios-card rounded-[26px] p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#111827] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#3B6EF6]" />
                  Oficjalny Kalendarz Akademicki PWr
                </h3>
                <a
                  href="https://pwr.edu.pl/studenci/kalendarz-akademicki"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] text-[#3B6EF6] inline-flex items-center gap-1 mt-0.5"
                >
                  pwr.edu.pl/studenci/kalendarz-akademicki <ExternalLink className="w-3 h-3" />
                </a>
                {academicCal && (
                  <p className="text-[10px] text-[#9CA3AF] mt-1">
                    Ostatnie przeładowanie:{' '}
                    {new Date(academicCal.fetched_at).toLocaleString('pl-PL', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                )}
              </div>
            </div>

            <button
              onClick={handleSyncAcademicCalendar}
              disabled={acadBusy}
              className="w-full py-3 rounded-full bg-[#3B6EF6] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${acadBusy ? 'animate-spin' : ''}`} />
              {acadBusy
                ? 'Pobieranie z pwr.edu.pl...'
                : academicCal
                  ? 'Przeładuj kalendarz z pwr.edu.pl'
                  : 'Pobierz kalendarz z pwr.edu.pl'}
            </button>

            {acadError && (
              <div className="rounded-2xl bg-rose-50 p-3 text-xs font-semibold text-rose-600">{acadError}</div>
            )}
          </div>

          {academicCal && (
            <>
              {/* Day Swaps (automatically applied to Plan!) */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-[#6B7280] px-1">
                  🔁 Zamiany dni tygodnia ({academicCal.swaps.length}) — działają automatycznie w Planie!
                </p>
                <div className="space-y-2">
                  {academicCal.swaps.map((sw, i) => {
                    const isPast = sw.date < todayISO;
                    return (
                      <button
                        key={i}
                        onClick={() => {
                          setWeekAnchorISO(sw.date);
                          setParityView('week');
                          setSubTab('schedule');
                        }}
                        className={`w-full ios-card rounded-[20px] p-3.5 text-left flex items-center justify-between gap-3 cursor-pointer ${
                          isPast ? 'opacity-55' : 'border border-amber-200/80'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-[#111827]">{sw.date}</p>
                          <p className="text-xs text-[#6B7280] mt-0.5">
                            Zajęcia jak w{' '}
                            <span className="font-bold text-[#111827]">
                              {WEEKDAY_NAMES[sw.target_weekday].toLowerCase()} ({sw.target_parity})
                            </span>
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold shrink-0 ${
                            sw.target_parity === 'TN'
                              ? 'bg-[#DCE8FD] text-[#2554D6]'
                              : 'bg-purple-100 text-purple-700'
                          }`}
                        >
                          → {sw.target_parity}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Semesters */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-[#6B7280] px-1">📅 Semestry i sesje</p>
                {academicCal.semesters.map((sem, i) => (
                  <div key={i} className="ios-card rounded-[22px] p-4 space-y-1.5 text-xs">
                    <p className="text-sm font-bold text-[#111827]">{sem.name}</p>
                    {sem.classes_start && sem.classes_end && (
                      <p className="text-[#6B7280]">
                        Zajęcia: <strong className="text-[#111827]">{sem.classes_start} – {sem.classes_end}</strong>
                      </p>
                    )}
                    {sem.exam_start && sem.exam_end && (
                      <p className="text-[#6B7280]">
                        Sesja: <strong className="text-rose-600">{sem.exam_start} – {sem.exam_end}</strong>
                      </p>
                    )}
                    {sem.break_start && sem.break_end && (
                      <p className="text-[#6B7280]">
                        Przerwa: <strong className="text-emerald-700">{sem.break_start} – {sem.break_end}</strong>
                      </p>
                    )}
                  </div>
                ))}
              </div>

              {/* Days off */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-[#6B7280] px-1">
                  🎉 Dni wolne i ferie ({academicCal.days_off.length})
                </p>
                <div className="ios-card rounded-[22px] divide-y divide-slate-100 overflow-hidden">
                  {academicCal.days_off.map((d, i) => (
                    <div
                      key={i}
                      className={`px-4 py-2.5 flex items-center justify-between gap-2 text-xs ${
                        d.end_date < todayISO ? 'opacity-50' : ''
                      }`}
                    >
                      <span className="font-medium text-[#111827] truncate">{d.title}</span>
                      <span className="text-[11px] font-bold text-[#3B6EF6] shrink-0">
                        {d.start_date === d.end_date ? d.start_date : `${d.start_date} – ${d.end_date}`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </section>
      )}

      {/* ─── TAB 3: EXAMS, LABS & PROJECTS DEADLINES ─── */}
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

      {/* ─── TAB 4: USOS LINK & ICS IMPORTER ─── */}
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
