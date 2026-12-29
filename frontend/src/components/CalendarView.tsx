import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Bell,
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  MapPin,
  MoreHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { calendarApi } from '../lib/api';
import { formatTimeLocal, getPwrWeekForDate, pluralPl, toLocalDateISO } from '../lib/pastels';
import type { CalendarEvent, CoupleSettings, EventCategory, FreeSlot, RecurrenceType, Visibility } from '../types';
import { BottomSearchFab, ViewHeader } from './PlanawayUI';

interface CalendarViewProps {
  listTitle?: string;
  weekStartsOn?: 'monday' | 'sunday';
  use24h?: boolean;
  couple: CoupleSettings;
  syncVersion: number;
  onChanged: () => void;
  onBack?: () => void;
  onEditList?: () => void;
}

const WEEKDAY_LETTERS_MON = ['P', 'W', 'Ś', 'C', 'P', 'S', 'N'];
const WEEKDAY_LETTERS_SUN = ['N', 'P', 'W', 'Ś', 'C', 'P', 'S'];

function getWeekDates(anchorISO: string, weekStartsOn: 'monday' | 'sunday' = 'monday') {
  const anchor = new Date(`${anchorISO}T12:00:00`);
  const day = anchor.getDay();
  const diff = weekStartsOn === 'sunday' ? -day : day === 0 ? -6 : 1 - day;
  const start = new Date(anchor);
  start.setDate(anchor.getDate() + diff);
  const letters = weekStartsOn === 'sunday' ? WEEKDAY_LETTERS_SUN : WEEKDAY_LETTERS_MON;
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return { iso: toLocalDateISO(d), dayNum: d.getDate(), letter: letters[i] };
  });
}

function getMonthGrid(year: number, month: number, weekStartsOn: 'monday' | 'sunday' = 'monday'): (string | null)[] {
  const first = new Date(year, month, 1);
  const startOffset = weekStartsOn === 'sunday' ? first.getDay() : (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (string | null)[] = Array(startOffset).fill(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(toLocalDateISO(new Date(year, month, d)));
  }
  return cells;
}

export function CalendarView({
  listTitle,
  weekStartsOn = 'monday',
  use24h = true,
  couple,
  syncVersion,
  onChanged,
  onBack,
  onEditList,
}: CalendarViewProps) {
  const todayISO = toLocalDateISO();
  const [selectedDate, setSelectedDate] = useState(todayISO);
  const [cursorMonth, setCursorMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [freeSlots, setFreeSlots] = useState<FreeSlot[]>([]);
  const [search, setSearch] = useState('');
  const [showMonthSheet, setShowMonthSheet] = useState(false);

  // Event Info Modal
  const [editing, setEditing] = useState<CalendarEvent | null>(null);
  const [showEventModal, setShowEventModal] = useState(false);
  const [title, setTitle] = useState('');
  const [dateStr, setDateStr] = useState(todayISO);
  const [startTime, setStartTime] = useState('14:30');
  const [endTime, setEndTime] = useState('15:30');
  const [allDay, setAllDay] = useState(false);
  const [location, setLocation] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('shared');
  const [category, setCategory] = useState<EventCategory>('event');
  const [recurrence, setRecurrence] = useState<RecurrenceType>('none');
  const [reminderMinutes, setReminderMinutes] = useState<number>(60);
  const [saving, setSaving] = useState(false);

  const loadMonthData = useCallback(async () => {
    // Pad by +/-7 days so week-strip days across month boundaries also load events and dots
    const start = toLocalDateISO(new Date(cursorMonth.year, cursorMonth.month, -6));
    const end = toLocalDateISO(new Date(cursorMonth.year, cursorMonth.month + 1, 7));
    try {
      const [evs, slots] = await Promise.all([
        calendarApi.list(start, end),
        calendarApi.freeSlots(selectedDate),
      ]);
      setEvents(evs);
      setFreeSlots(slots);
    } catch {
      // ignore transient error
    }
  }, [cursorMonth.year, cursorMonth.month, selectedDate]);

  useEffect(() => {
    loadMonthData();
  }, [loadMonthData, syncVersion]);

  const weekDays = useMemo(() => getWeekDates(selectedDate, weekStartsOn), [selectedDate, weekStartsOn]);
  const monthGrid = useMemo(
    () => getMonthGrid(cursorMonth.year, cursorMonth.month, weekStartsOn),
    [cursorMonth, weekStartsOn],
  );

  const fmtTime = (iso: string) =>
    new Date(iso).toLocaleTimeString(use24h ? 'pl-PL' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: !use24h,
    });

  const eventsByDate = useMemo(() => {
    const map: Record<string, CalendarEvent[]> = {};
    for (const ev of events) {
      const d = toLocalDateISO(new Date(ev.start_at));
      if (!map[d]) map[d] = [];
      map[d].push(ev);
    }
    return map;
  }, [events]);

  const dayEvents = useMemo(() => {
    const list = (eventsByDate[selectedDate] ?? [])
      .slice()
      .sort((a, b) => Number(b.all_day) - Number(a.all_day) || a.start_at.localeCompare(b.start_at));
    if (!search.trim()) return list;
    return list.filter((e) => e.title.toLowerCase().includes(search.trim().toLowerCase()));
  }, [eventsByDate, selectedDate, search]);

  const nowMinutes = new Date().getHours() * 60 + new Date().getMinutes();
  const isTodaySelected = selectedDate === todayISO;

  const pwrWeek = useMemo(
    () =>
      getPwrWeekForDate(
        new Date(`${selectedDate}T12:00:00`),
        couple.pwr_semester_start,
        couple.pwr_odd_week_first,
      ),
    [selectedDate, couple.pwr_semester_start, couple.pwr_odd_week_first],
  );

  const formattedFullDate = useMemo(() => {
    const d = new Date(`${selectedDate}T12:00:00`);
    return new Intl.DateTimeFormat('pl-PL', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(d);
  }, [selectedDate]);

  const monthTitle = useMemo(
    () =>
      new Intl.DateTimeFormat('pl-PL', { month: 'long', year: 'numeric' }).format(
        new Date(cursorMonth.year, cursorMonth.month, 1),
      ),
    [cursorMonth],
  );

  const openCreateModal = () => {
    setEditing(null);
    setTitle('');
    setDateStr(selectedDate);
    setStartTime('14:30');
    setEndTime('15:30');
    setAllDay(false);
    setLocation('');
    setVisibility('shared');
    setCategory('event');
    setRecurrence('none');
    setReminderMinutes(60);
    setShowEventModal(true);
  };

  const openEditModal = (ev: CalendarEvent) => {
    setEditing(ev);
    setTitle(ev.title);
    setDateStr(toLocalDateISO(new Date(ev.start_at)));
    setStartTime(formatTimeLocal(ev.start_at));
    setEndTime(formatTimeLocal(ev.end_at));
    setAllDay(ev.all_day);
    setLocation(ev.location ?? '');
    setVisibility(ev.visibility);
    setCategory(ev.category);
    setRecurrence(ev.recurrence);
    setReminderMinutes(ev.reminder_minutes ?? 60);
    setShowEventModal(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const startIso = allDay
        ? new Date(`${dateStr}T00:00:00`).toISOString()
        : new Date(`${dateStr}T${startTime}:00`).toISOString();
      const endIso = allDay
        ? new Date(`${dateStr}T23:59:59`).toISOString()
        : new Date(`${dateStr}T${endTime}:00`).toISOString();

      const payload = {
        title: title.trim(),
        location: location.trim() || null,
        visibility,
        category,
        color: (category === 'date' ? 'blush' : category === 'pwr' ? 'sage' : 'sky') as 'blush' | 'sage' | 'sky',
        start_at: startIso,
        end_at: endIso,
        all_day: allDay,
        recurrence,
        reminder_minutes: reminderMinutes || null,
      };
      if (editing) {
        await calendarApi.update(editing.id, payload);
      } else {
        await calendarApi.create(payload);
      }
      setShowEventModal(false);
      await loadMonthData();
      onChanged();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    await calendarApi.remove(id);
    setShowEventModal(false);
    await loadMonthData();
    onChanged();
  };

  const selectDateAndSyncMonth = (iso: string) => {
    setSelectedDate(iso);
    const d = new Date(`${iso}T12:00:00`);
    setCursorMonth({ year: d.getFullYear(), month: d.getMonth() });
  };

  // Compute where to place the Planaway blue "Now" divider line in the timeline
  let nowInserted = false;

  return (
    <div className="space-y-4 pb-20 animate-fade-up">
      <ViewHeader
        title={listTitle || 'Wydarzenia'}
        onBack={onBack}
        right={
          <>
            <span className="px-2.5 py-1 rounded-full bg-[#EBF2FF] text-[#3B6EF6] text-[11px] font-bold">
              PWr {pwrWeek}
            </span>
            <button
              onClick={() => setShowMonthSheet(true)}
              className="ios-circle-btn"
              title="Kalendarz miesiąca"
            >
              <CalendarIcon className="w-4 h-4" />
            </button>
            {onEditList && (
              <button onClick={onEditList} className="ios-circle-btn" title="Ustawienia listy">
                <MoreHorizontal className="w-5 h-5" />
              </button>
            )}
          </>
        }
      />

      {/* Planaway Week Strip with Blue Dots */}
      <div className="grid grid-cols-7 gap-1 px-0.5">
        {weekDays.map((d) => {
          const isSelected = d.iso === selectedDate;
          const hasEvents = (eventsByDate[d.iso]?.length ?? 0) > 0;
          return (
            <button
              key={d.iso}
              onClick={() => selectDateAndSyncMonth(d.iso)}
              className={`flex flex-col items-center py-2 rounded-2xl transition-all cursor-pointer ${
                isSelected ? 'bg-[#3B6EF6] text-white shadow-md shadow-[#3B6EF6]/30' : 'text-[#374151]'
              }`}
            >
              <span className={`text-[10px] font-semibold ${isSelected ? 'text-white/80' : 'text-[#9CA3AF]'}`}>
                {d.letter}
              </span>
              <span className="text-[15px] font-bold mt-0.5">{d.dayNum}</span>
              <span className="mt-1 h-1.5 flex items-center">
                {hasEvents && (
                  <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-white' : 'bg-[#3B6EF6]'}`} />
                )}
              </span>
            </button>
          );
        })}
      </div>

      {/* Day Header Row ("Today / Sunday, December 27, 2026" + "8 events" pill) */}
      <div className="flex items-end justify-between px-1">
        <div>
          <h2 className="text-[26px] font-bold text-[#111827] tracking-tight leading-tight">
            {isTodaySelected ? 'Dziś' : formattedFullDate.split(',')[0]}
          </h2>
          <p className="text-xs font-medium text-[#6B7280] capitalize">{formattedFullDate}</p>
        </div>
        <span className="px-3 py-1 rounded-full bg-[#DCE8FD] text-[#2554D6] text-xs font-semibold">
          {pluralPl(dayEvents.length, 'wydarzenie', 'wydarzenia', 'wydarzeń')}
        </span>
      </div>

      {/* Shared Couple Free Slots Pill Strip (TwoDo killer feature in Planaway Blue style) */}
      {freeSlots.length > 0 && (
        <div className="ios-inset rounded-[20px] px-3.5 py-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#2554D6]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Wspólne wolne okna dla Was dwojga</span>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {freeSlots.map((slot, idx) => (
              <span
                key={idx}
                className="shrink-0 px-2.5 py-1 rounded-full bg-white border border-[#DCE8FD] text-[11px] font-semibold text-[#111827]"
              >
                {slot.start_time} – {slot.end_time}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* PLANAWAY CHRONOLOGICAL TIMELINE (matches IMG_4276) */}
      <div className="space-y-2">
        {dayEvents.length === 0 ? (
          <div className="ios-card rounded-[22px] p-8 text-center space-y-1.5">
            <p className="text-sm font-semibold text-[#374151]">Wolny dzień — brak wydarzeń</p>
            <p className="text-xs text-[#9CA3AF]">Dodaj randkę, zajęcia PWr lub przypomnienie przyciskiem +.</p>
          </div>
        ) : (
          dayEvents.map((ev, idx) => {
            const startDateObj = new Date(ev.start_at);
            const evMinutes = startDateObj.getHours() * 60 + startDateObj.getMinutes();
            const isPast = isTodaySelected && !ev.all_day && evMinutes < nowMinutes;

            let showNowLineBefore = false;
            if (isTodaySelected && !nowInserted && !ev.all_day && evMinutes >= nowMinutes) {
              showNowLineBefore = true;
              nowInserted = true;
            }

            return (
              <div key={`${ev.id}-${idx}`} className="space-y-2">
                {showNowLineBefore && (
                  <div className="flex items-center gap-2 py-1">
                    <span className="text-[11px] font-bold text-[#3B6EF6] w-14 text-right">Teraz</span>
                    <div className="flex-1 h-[2px] bg-[#3B6EF6] rounded-full relative">
                      <span className="w-2 h-2 rounded-full bg-[#3B6EF6] absolute -left-1 -top-[3px]" />
                    </div>
                  </div>
                )}

                <button
                  onClick={() => openEditModal(ev)}
                  className="w-full flex items-center gap-3 text-left cursor-pointer group"
                >
                  <span
                    className={`w-14 text-right text-xs font-semibold shrink-0 ${
                      isPast ? 'text-[#9CA3AF]' : 'text-[#3B6EF6]'
                    }`}
                  >
                    {ev.all_day ? 'Cały dzień' : fmtTime(ev.start_at)}
                  </span>

                  <div
                    className={`flex-1 min-w-0 rounded-[18px] px-4 py-3 flex items-center justify-between gap-2 transition-all border ${
                      isPast
                        ? 'bg-[#F8F9FC] border-slate-200/50 text-[#9CA3AF]'
                        : 'bg-white border-slate-200/70 shadow-[0_2px_8px_rgba(15,23,42,0.04)] text-[#111827] group-hover:border-[#C5DAFC]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className={`text-[15px] font-semibold truncate ${isPast ? 'text-[#8E95A5]' : 'text-[#111827]'}`}>
                        {ev.title}
                      </p>
                      {(ev.location || ev.recurrence !== 'none') && (
                        <p className="text-[11px] text-[#6B7280] flex items-center gap-2 mt-0.5 truncate">
                          {ev.location && (
                            <span className="inline-flex items-center gap-0.5">
                              <MapPin className="w-3 h-3" /> {ev.location}
                            </span>
                          )}
                          {ev.recurrence !== 'none' && <span>↻ cykliczne</span>}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[11px]">{ev.visibility === 'shared' ? '💕' : '🔒'}</span>
                      <Bell
                        className={`w-3.5 h-3.5 ${
                          isPast ? 'text-[#CBD5E1]' : 'text-[#3B6EF6]/70 fill-[#3B6EF6]/20'
                        }`}
                      />
                    </div>
                  </div>
                </button>
              </div>
            );
          })
        )}
      </div>

      <BottomSearchFab
        query={search}
        onQueryChange={setSearch}
        placeholder="Szukaj wydarzeń..."
        onAdd={openCreateModal}
      />

      {/* MONTH CALENDAR SHEET (matches IMG_4278) */}
      {showMonthSheet && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
          <div className="w-full max-w-md rounded-[30px] bg-white p-5 space-y-4 shadow-2xl animate-fade-up">
            <div className="flex items-center justify-between">
              <button onClick={() => setShowMonthSheet(false)} className="ios-circle-btn">
                <X className="w-4 h-4" />
              </button>
              <h3 className="text-[16px] font-bold text-[#111827]">Kalendarz</h3>
              <div className="w-9" />
            </div>

            <div className="flex items-center justify-between px-1">
              <p className="text-base font-bold text-[#111827] capitalize">{monthTitle}</p>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() =>
                    setCursorMonth((m) =>
                      m.month === 0 ? { year: m.year - 1, month: 11 } : { year: m.year, month: m.month - 1 },
                    )
                  }
                  className="w-8 h-8 rounded-full bg-[#F4F6FA] text-[#3B6EF6] flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() =>
                    setCursorMonth((m) =>
                      m.month === 11 ? { year: m.year + 1, month: 0 } : { year: m.year, month: m.month + 1 },
                    )
                  }
                  className="w-8 h-8 rounded-full bg-[#F4F6FA] text-[#3B6EF6] flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-y-2 text-center">
              {(weekStartsOn === 'sunday'
                ? ['NDZ', 'PON', 'WT', 'ŚR', 'CZW', 'PT', 'SOB']
                : ['PON', 'WT', 'ŚR', 'CZW', 'PT', 'SOB', 'NDZ']
              ).map((d) => (
                <span key={d} className="text-[10px] font-bold text-[#9CA3AF]">
                  {d}
                </span>
              ))}
              {monthGrid.map((iso, idx) => {
                if (!iso) return <div key={`empty-${idx}`} />;
                const isSelected = iso === selectedDate;
                const isToday = iso === todayISO;
                const hasEv = (eventsByDate[iso]?.length ?? 0) > 0;
                return (
                  <button
                    key={iso}
                    onClick={() => {
                      setSelectedDate(iso);
                      setShowMonthSheet(false);
                    }}
                    className="flex flex-col items-center py-1 cursor-pointer"
                  >
                    <span
                      className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-semibold transition-all ${
                        isSelected
                          ? 'bg-[#3B6EF6] text-white shadow-md'
                          : isToday
                            ? 'bg-[#DCE8FD] text-[#2554D6]'
                            : 'text-[#111827] hover:bg-[#F4F6FA]'
                      }`}
                    >
                      {Number(iso.slice(8, 10))}
                    </span>
                    <span className={`w-1.5 h-1.5 rounded-full mt-0.5 ${hasEv ? 'bg-[#3B6EF6]' : 'bg-transparent'}`} />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* EVENT INFO MODAL (matches IMG_4277) */}
      {showEventModal && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={handleSave}
            className="w-full max-w-md rounded-[30px] bg-[#F6F7FB] p-4 space-y-3.5 shadow-2xl max-h-[88dvh] overflow-y-auto animate-fade-up"
          >
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => setShowEventModal(false)} className="ios-circle-btn">
                <X className="w-4 h-4" />
              </button>
              <h3 className="text-[16px] font-bold text-[#111827]">Szczegóły wydarzenia</h3>
              <div className="flex items-center gap-2">
                {editing && (
                  <button
                    type="button"
                    onClick={() => handleDelete(editing.id)}
                    className="ios-circle-btn text-rose-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="submit"
                  disabled={saving}
                  className="w-9 h-9 rounded-full bg-[#3B6EF6] text-white flex items-center justify-center shadow-md cursor-pointer"
                >
                  <Check className="w-4 h-4 stroke-[2.5]" />
                </button>
              </div>
            </div>

            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Nazwa wydarzenia..."
              required
              className="w-full px-4 py-3.5 rounded-[18px] bg-white border border-[#DCE8FD] text-[15px] font-semibold text-[#111827] focus:outline-none"
            />

            {/* Schedule Card */}
            <div className="ios-card rounded-[20px] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#6B7280]">Cały dzień</span>
                <button
                  type="button"
                  onClick={() => setAllDay((v) => !v)}
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${
                    allDay ? 'bg-[#3B6EF6]' : 'bg-[#E5E7EB]'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      allDay ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={dateStr}
                  onChange={(e) => setDateStr(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-[#F6F7FB] text-xs font-semibold text-[#111827]"
                />
                <input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Miejsce (opcjonalnie)"
                  className="px-3 py-2 rounded-xl bg-[#F6F7FB] text-xs font-medium text-[#111827]"
                />
              </div>

              {!allDay && (
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-[#F6F7FB] rounded-xl px-3 py-2 flex items-center justify-between">
                    <span className="text-[11px] font-medium text-[#6B7280]">Start</span>
                    <input
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="text-xs font-bold text-[#111827] bg-transparent"
                    />
                  </div>
                  <div className="bg-[#F6F7FB] rounded-xl px-3 py-2 flex items-center justify-between">
                    <span className="text-[11px] font-medium text-[#6B7280]">Koniec</span>
                    <input
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="text-xs font-bold text-[#111827] bg-transparent"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Repeat & Category */}
            <div className="ios-card rounded-[20px] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#6B7280]">Powtarzanie</span>
                <select
                  value={recurrence}
                  onChange={(e) => setRecurrence(e.target.value as RecurrenceType)}
                  className="text-xs font-semibold text-[#3B6EF6] bg-[#EBF2FF] px-2.5 py-1.5 rounded-xl"
                >
                  <option value="none">Nigdy</option>
                  <option value="daily">Codziennie</option>
                  <option value="weekly">Co tydzień</option>
                  <option value="biweekly">Co 2 tygodnie (TP/TN)</option>
                  <option value="monthly">Co miesiąc</option>
                  <option value="yearly">Co rok</option>
                </select>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#6B7280]">Przypomnienie Push</span>
                <select
                  value={reminderMinutes}
                  onChange={(e) => setReminderMinutes(Number(e.target.value))}
                  className="text-xs font-semibold text-[#3B6EF6] bg-[#EBF2FF] px-2.5 py-1.5 rounded-xl"
                >
                  <option value={0}>Brak</option>
                  <option value={15}>15 min przed</option>
                  <option value={30}>30 min przed</option>
                  <option value={60}>1 godz. przed</option>
                  <option value={120}>2 godz. przed</option>
                  <option value={1440}>1 dzień przed</option>
                </select>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#6B7280]">Kategoria</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as EventCategory)}
                  className="text-xs font-semibold text-[#111827] bg-[#F6F7FB] px-2.5 py-1.5 rounded-xl"
                >
                  <option value="event">📅 Wydarzenie</option>
                  <option value="date">💕 Randka</option>
                  <option value="pwr">🎓 PWr / Studia</option>
                  <option value="birthday">🎂 Urodziny / Rocznica</option>
                  <option value="deadline">⏰ Deadline</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setVisibility('shared')}
                  className={`py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                    visibility === 'shared' ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-[#F6F7FB] text-[#6B7280]'
                  }`}
                >
                  💕 Wspólne
                </button>
                <button
                  type="button"
                  onClick={() => setVisibility('private')}
                  className={`py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                    visibility === 'private' ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-[#F6F7FB] text-[#6B7280]'
                  }`}
                >
                  🔒 Prywatne
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
