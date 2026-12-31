import { useMemo, useState, type FormEvent } from 'react';
import {
  BarChart3,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  MoreHorizontal,
  Plus,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { habitsApi, resolutionsApi } from '../lib/api';
import { pluralPl, toLocalDateISO } from '../lib/pastels';
import type { HabitItem, HabitKind, HabitStats, ResolutionItem, User, Visibility } from '../types';
import { BottomSearchFab, ProgressRing, ViewHeader } from './PlanawayUI';

interface HabitsViewProps {
  viewMode: 'habits' | 'resolutions';
  listId?: number;
  listTitle?: string;
  listSettings?: Record<string, unknown>;
  onUpdateListSettings?: (next: Record<string, unknown>) => Promise<void>;
  habits: HabitItem[];
  stats: HabitStats | null;
  resolutions: ResolutionItem[];
  user: User;
  partner: User | null;
  onRefresh: () => void;
  onBack?: () => void;
  onEditList?: () => void;
}

const WEEKDAY_LETTERS = ['P', 'W', 'Ś', 'C', 'P', 'S', 'N'];
const HABIT_ICONS = ['💧', '🧘', '📚', '🏃', '🥗', '💊', '🌙', '✍️', '💪', '🎵', '🧹', '🚫'];
const RES_AREAS = ['Finanse', 'Fitness', 'Zdrowie', 'Umysł', 'Studia', 'Związek', 'Dom', 'Kreatywność', 'Podróże'];
const AREA_EMOJIS: Record<string, string> = {
  Finanse: '💵',
  Fitness: '🏃',
  Zdrowie: '💚',
  Umysł: '🧠',
  Studia: '🎓',
  Związek: '💕',
  Dom: '🏠',
  Kreatywność: '🎨',
  Podróże: '✈️',
};

function getLast7Days(todayISO: string) {
  const today = new Date(`${todayISO}T12:00:00`);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() - (6 - i));
    const idx = (d.getDay() + 6) % 7;
    return { iso: toLocalDateISO(d), dayNum: d.getDate(), letter: WEEKDAY_LETTERS[idx] };
  });
}

export function HabitsView({
  viewMode,
  listId,
  listTitle,
  listSettings,
  onUpdateListSettings,
  habits,
  stats,
  resolutions,
  partner,
  onRefresh,
  onBack,
  onEditList,
}: HabitsViewProps) {
  const todayISO = toLocalDateISO();
  const [search, setSearch] = useState('');
  const [showProgressModal, setShowProgressModal] = useState(false);
  const [progressMode, setProgressMode] = useState<'month' | 'year'>('month');

  // Resolution year & Word of the Year (exact Screenshot 5!)
  const [activeYear, setActiveYear] = useState<number>(
    Number(listSettings?.target_year ?? 2027),
  );
  const wordOfYear = String(listSettings?.word_of_the_year ?? 'best self');
  const [editingWord, setEditingWord] = useState(false);
  const [wordDraft, setWordDraft] = useState(wordOfYear);

  // Habit create modal
  const [showHabitModal, setShowHabitModal] = useState(false);
  const [hTitle, setHTitle] = useState('');
  const [hIcon, setHIcon] = useState('💧');
  const [hKind, setHKind] = useState<HabitKind>('boolean');
  const [hTarget, setHTarget] = useState('1');
  const [hUnit, setHUnit] = useState('ml');
  const [hVisibility, setHVisibility] = useState<Visibility>('shared');
  const [hChallengeDays, setHChallengeDays] = useState('');

  // Resolution create / detail modal (with measurable target like "Save 1.000 PLN · +50 PLN")
  const [showResModal, setShowResModal] = useState(false);
  const [selectedRes, setSelectedRes] = useState<ResolutionItem | null>(null);
  const [rTitle, setRTitle] = useState('');
  const [rArea, setRArea] = useState('Finanse');
  const [rVisibility, setRVisibility] = useState<Visibility>('shared');
  const [rHasTarget, setRHasTarget] = useState(true);
  const [rTargetVal, setRTargetVal] = useState('1000');
  const [rStepVal, setRStepVal] = useState('50');
  const [rUnit, setRUnit] = useState('PLN');

  const last7 = useMemo(() => getLast7Days(todayISO), [todayISO]);

  const filteredHabits = useMemo(() => {
    if (!search.trim()) return habits;
    return habits.filter((h) => h.title.toLowerCase().includes(search.trim().toLowerCase()));
  }, [habits, search]);

  const doneToday = habits.filter((h) => (h.my_week[todayISO] ?? 0) >= h.target_value).length;
  const habitsPct = habits.length ? Math.round((doneToday / habits.length) * 100) : 0;

  const filteredRes = useMemo(() => {
    return resolutions.filter((r) => {
      if (r.year !== activeYear) return false;
      if (search.trim() && !r.title.toLowerCase().includes(search.trim().toLowerCase())) return false;
      return true;
    });
  }, [resolutions, activeYear, search]);

  const handleLogHabit = async (h: HabitItem, dateIso: string, delta?: number) => {
    await habitsApi.log(h.id, { log_date: dateIso, delta });
    onRefresh();
  };

  const handleCreateHabit = async (e: FormEvent) => {
    e.preventDefault();
    if (!hTitle.trim()) return;
    await habitsApi.create({
      title: hTitle.trim(),
      icon: hIcon,
      color: 'sky',
      visibility: hVisibility,
      kind: hKind,
      target_value: hKind === 'counter' ? Math.max(1, Number(hTarget) || 1) : 1,
      unit: hKind === 'counter' ? hUnit.trim() || 'raz' : null,
      challenge_days: hChallengeDays ? Number(hChallengeDays) : null,
      list_id: listId ?? null,
    });
    setHTitle('');
    setShowHabitModal(false);
    onRefresh();
  };

  const handleCreateResolution = async (e: FormEvent) => {
    e.preventDefault();
    if (!rTitle.trim()) return;
    await resolutionsApi.create({
      title: rTitle.trim(),
      year: activeYear,
      category: rArea,
      color: 'sky',
      visibility: rVisibility,
      progress: 0,
      target_value: rHasTarget ? Math.max(1, Number(rTargetVal) || 100) : null,
      current_value: 0,
      step_value: rHasTarget ? Math.max(1, Number(rStepVal) || 1) : 1,
      unit: rHasTarget ? rUnit.trim() || 'pkt' : null,
      list_id: listId ?? null,
      milestones: [],
    });
    setRTitle('');
    setShowResModal(false);
    onRefresh();
  };

  const quickAddResolutionStep = async (res: ResolutionItem) => {
    if (res.target_value && res.target_value > 0) {
      const nextVal = Math.min(res.target_value, (res.current_value ?? 0) + (res.step_value ?? 1));
      const updated = await resolutionsApi.update(res.id, { current_value: nextVal });
      if (selectedRes?.id === res.id) setSelectedRes(updated);
    } else {
      const next = Math.min(100, res.progress + 10);
      const updated = await resolutionsApi.update(res.id, { progress: next, completed: next >= 100 });
      if (selectedRes?.id === res.id) setSelectedRes(updated);
    }
    onRefresh();
  };

  const saveWordOfYear = async () => {
    setEditingWord(false);
    if (onUpdateListSettings) {
      await onUpdateListSettings({
        ...(listSettings ?? {}),
        word_of_the_year: wordDraft.trim() || 'best self',
        target_year: activeYear,
      });
    }
  };

  return (
    <div className="space-y-4 pb-24 animate-fade-up">
      <ViewHeader
        title={listTitle || (viewMode === 'habits' ? 'Nawyki' : 'Postanowienia')}
        onBack={onBack}
        right={
          <>
            {viewMode === 'habits' && (
              <button
                onClick={() => setShowProgressModal(true)}
                className="ios-circle-btn"
                title="Postępy i statystyki"
              >
                <BarChart3 className="w-4 h-4" />
              </button>
            )}
            {onEditList && (
              <button onClick={onEditList} className="ios-circle-btn" title="Ustawienia listy">
                <MoreHorizontal className="w-5 h-5" />
              </button>
            )}
          </>
        }
      />

      {/* ─── HABITS VIEW ─── */}
      {viewMode === 'habits' && (
        <div className="space-y-4">
          <div className="text-center">
            <p className="text-[11px] font-medium text-[#9CA3AF]">Ten tydzień</p>
            <div className="grid grid-cols-7 gap-1 mt-2">
              {last7.map((d) => {
                const isToday = d.iso === todayISO;
                return (
                  <div
                    key={d.iso}
                    className={`flex flex-col items-center py-1.5 rounded-2xl ${
                      isToday ? 'bg-[#3B6EF6] text-white shadow-sm' : 'text-[#374151]'
                    }`}
                  >
                    <span className={`text-[10px] font-semibold ${isToday ? 'text-white/80' : 'text-[#9CA3AF]'}`}>
                      {d.letter}
                    </span>
                    <span className="text-sm font-bold">{d.dayNum}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="ios-inset rounded-[24px] p-4 flex items-center gap-4">
            <ProgressRing value={habitsPct} size={54} strokeWidth={5}>
              <span className="text-sm font-bold text-[#3B6EF6]">{doneToday}</span>
            </ProgressRing>
            <div className="flex-1 min-w-0 space-y-1">
              <p className="text-[15px] font-bold text-[#111827]">
                {doneToday} z {habits.length} ukończonych
              </p>
              <p className="text-xs text-[#6B7280]">
                {pluralPl(Math.max(0, habits.length - doneToday), 'nawyk został', 'nawyki zostały', 'nawyków zostało')} na dziś.
              </p>
              <div className="h-1.5 rounded-full bg-[#E5EAF4] overflow-hidden">
                <div className="h-full rounded-full bg-[#3B6EF6] transition-all" style={{ width: `${habitsPct}%` }} />
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {filteredHabits.length === 0 ? (
              <div className="ios-card rounded-[22px] p-8 text-center space-y-1.5">
                <p className="text-sm font-semibold text-[#374151]">Brak nawyków</p>
                <p className="text-xs text-[#9CA3AF]">Kliknij +, aby dodać nawyk lub wspólne wyzwanie.</p>
              </div>
            ) : (
              filteredHabits.map((h) => {
                const todayVal = h.my_week[todayISO] ?? 0;
                const progressPct = Math.min(100, Math.round((todayVal / Math.max(1, h.target_value)) * 100));
                const step = h.unit?.toLowerCase() === 'ml' ? 250 : 1;

                return (
                  <div key={h.id} className="ios-card rounded-[24px] p-4 space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          onClick={() => handleLogHabit(h, todayISO, h.kind === 'counter' ? step : undefined)}
                          className="w-11 h-11 rounded-full bg-[#EBF2FF] text-xl flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform"
                        >
                          {h.icon}
                        </button>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-[15px] font-bold text-[#111827] truncate">{h.title}</p>
                            {h.challenge_days && (
                              <span className="px-2 py-0.5 rounded-full bg-[#EBF2FF] text-[#3B6EF6] text-[10px] font-bold">
                                {h.challenge_days}d
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#6B7280]">
                            {h.kind === 'counter'
                              ? `Kliknij ikonę, aby dodać +${step} ${h.unit ?? ''}`
                              : 'Kliknij dzień, aby odhaczyć'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="px-2.5 py-1 rounded-full bg-[#EBF2FF] text-[#2554D6] text-xs font-bold inline-flex items-center gap-1">
                          <Flame className="w-3.5 h-3.5 fill-[#3B6EF6] text-[#3B6EF6]" />
                          {h.my_streak}
                        </span>
                        <button
                          onClick={async () => {
                            await habitsApi.remove(h.id);
                            onRefresh();
                          }}
                          className="p-1.5 text-[#CBD5E1] hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-7 gap-1 pt-1">
                      {last7.map((d) => {
                        const val = h.my_week[d.iso] ?? 0;
                        const isDone = val >= h.target_value;
                        const isPartial = val > 0 && !isDone;
                        return (
                          <button
                            key={d.iso}
                            onClick={() => handleLogHabit(h, d.iso, h.kind === 'counter' ? step : undefined)}
                            className="flex flex-col items-center gap-1 cursor-pointer"
                          >
                            <span className="text-[10px] font-semibold text-[#9CA3AF]">{d.letter}</span>
                            <span
                              className={`w-9 h-9 rounded-full flex items-center justify-center text-base transition-all ${
                                isDone
                                  ? 'bg-[#3B6EF6] shadow-sm scale-105'
                                  : isPartial
                                    ? 'bg-[#DCE8FD]'
                                    : 'bg-[#F4F6FA] opacity-45 grayscale'
                              }`}
                            >
                              {h.icon}
                            </span>
                            <span
                              className={`text-[10px] font-semibold ${
                                d.iso === todayISO ? 'text-[#3B6EF6]' : 'text-[#9CA3AF]'
                              }`}
                            >
                              {d.dayNum}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {h.kind === 'counter' && (
                      <div className="bg-[#F6F7FB] rounded-[18px] p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-[#111827]">
                            {todayVal} {h.unit}{' '}
                            <span className="font-normal text-[#6B7280]">z {h.target_value} {h.unit}</span>
                          </p>
                          <button
                            onClick={() => handleLogHabit(h, todayISO, step)}
                            className="px-3 py-1 rounded-full bg-[#DCE8FD] text-[#2554D6] text-xs font-bold cursor-pointer active:scale-95"
                          >
                            + {step} {h.unit}
                          </button>
                        </div>
                        <div className="h-1.5 rounded-full bg-[#E5EAF4] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#3B6EF6] transition-all"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {h.visibility === 'shared' && partner && (
                      <div className="flex items-center justify-between text-[11px] font-medium text-[#6B7280] pt-1 border-t border-slate-100">
                        <span>
                          {partner.avatar_emoji} {partner.display_name}: seria {pluralPl(h.partner_streak, 'dzień', 'dni', 'dni')}
                        </span>
                        <span className="font-semibold text-[#3B6EF6]">
                          {(h.partner_week[todayISO] ?? 0) >= h.target_value ? '✓ Dziś zrobione' : 'Czeka na dziś'}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ─── RESOLUTIONS VIEW (exact match to Screenshot 5!) ─── */}
      {viewMode === 'resolutions' && (
        <div className="space-y-4">
          {/* Year switcher + editable Word of the Year */}
          <div className="text-center space-y-1 pt-1">
            <div className="flex items-center justify-center gap-6">
              <button
                onClick={() => setActiveYear((y) => y - 1)}
                className="w-8 h-8 rounded-full bg-white/80 text-[#3B6EF6] flex items-center justify-center shadow-xs cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <h2 className="text-[42px] font-extrabold text-[#3B6EF6] tracking-tight leading-none">
                {activeYear}
              </h2>
              <button
                onClick={() => setActiveYear((y) => y + 1)}
                className="w-8 h-8 rounded-full bg-white/80 text-[#3B6EF6] flex items-center justify-center shadow-xs cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#9CA3AF] pt-1">Słowo roku</p>
            {editingWord ? (
              <div className="flex items-center justify-center gap-1.5 pt-1">
                <input
                  value={wordDraft}
                  onChange={(e) => setWordDraft(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && saveWordOfYear()}
                  autoFocus
                  className="px-3 py-1 rounded-full bg-white border border-[#DCE8FD] font-editorial italic text-xl font-bold text-center text-[#111827] w-48"
                />
                <button
                  onClick={saveWordOfYear}
                  className="w-8 h-8 rounded-full bg-[#3B6EF6] text-white flex items-center justify-center cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => {
                  setWordDraft(wordOfYear);
                  setEditingWord(true);
                }}
                className="font-editorial italic text-3xl font-bold text-[#111827] hover:opacity-75 cursor-pointer"
                title="Kliknij, aby zmienić słowo roku"
              >
                {wordOfYear}
              </button>
            )}
          </div>

          {/* 12-month progress card (Screenshot 5) */}
          <div className="ios-inset rounded-[24px] p-4 space-y-2.5">
            <div className="grid grid-cols-12 gap-1.5">
              {Array.from({ length: 12 }).map((_, idx) => {
                const nowYear = new Date().getFullYear();
                const filled = activeYear < nowYear || (activeYear === nowYear && idx <= new Date().getMonth());
                return (
                  <div key={idx} className="text-center space-y-1">
                    <div className={`h-1.5 rounded-full ${filled ? 'bg-[#3B6EF6]' : 'bg-[#DCE8FD]'}`} />
                    <span className="text-[10px] font-semibold text-[#6B7280] block">{idx + 1}</span>
                  </div>
                );
              })}
            </div>
            <p className="text-sm font-bold text-[#111827]">
              {filteredRes.length} {filteredRes.length === 1 ? 'postanowienie' : 'postanowień'}
            </p>
          </div>

          {/* "Your Year" monthly squares matrix card (Screenshot 5) */}
          {filteredRes.length > 0 && (
            <div className="ios-inset rounded-[24px] p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[#DCE8FD] text-[#3B6EF6] flex items-center justify-center">
                  <Target className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-[15px] font-bold text-[#111827]">Twój rok</p>
                  <p className="text-[11px] text-[#6B7280]">Każdy miesiąc wypełniony postępem</p>
                </div>
              </div>
              <div className="space-y-2">
                {filteredRes.map((r) => {
                  const filledMonths = Math.round((r.progress / 100) * 12);
                  return (
                    <div key={r.id} className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-lg bg-[#3B6EF6] text-white text-xs flex items-center justify-center shrink-0">
                        {AREA_EMOJIS[r.category] ?? '🎯'}
                      </span>
                      <div className="grid grid-cols-12 gap-1 flex-1">
                        {Array.from({ length: 12 }).map((_, mIdx) => (
                          <div
                            key={mIdx}
                            className={`h-5 rounded-[5px] ${
                              mIdx < filledMonths ? 'bg-[#3B6EF6]' : 'bg-[#DCE8FD]/70'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Resolution Cards with measurable targets + quick "+50 PLN" button (EXACT Screenshot 5!) */}
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-[#6B7280] px-1">
              Postanowienia <span className="text-[#9CA3AF] ml-1">{filteredRes.length}</span>
            </p>

            {filteredRes.length === 0 ? (
              <div className="ios-card rounded-[24px] p-8 text-center space-y-1.5">
                <p className="text-sm font-semibold text-[#374151]">Brak postanowień na {activeYear}</p>
                <p className="text-xs text-[#9CA3AF]">Kliknij +, aby dodać swój pierwszy cel na ten rok!</p>
              </div>
            ) : (
              filteredRes.map((r) => {
                const statusLabel = r.completed
                  ? '✓ Osiągnięte'
                  : r.progress > 0
                    ? '↗ W toku'
                    : 'Nierozpoczęte';
                return (
                  <div key={r.id} className="ios-card rounded-[26px] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <button
                        onClick={() => setSelectedRes(r)}
                        className="flex items-center gap-3 min-w-0 text-left flex-1 cursor-pointer"
                      >
                        <div className="w-12 h-12 rounded-2xl bg-[#3B6EF6] text-white text-xl flex items-center justify-center shrink-0 shadow-xs">
                          {AREA_EMOJIS[r.category] ?? '🎯'}
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-[16px] font-bold text-[#111827] truncate">{r.title}</h3>
                          <p className="text-xs text-[#6B7280]">
                            {r.category} • Start 1 sty {r.year}
                          </p>
                        </div>
                      </button>

                      <button onClick={() => setSelectedRes(r)} className="cursor-pointer shrink-0">
                        <ProgressRing value={r.progress} size={52} strokeWidth={5}>
                          <span className="text-xs font-bold text-[#111827]">{r.progress}%</span>
                        </ProgressRing>
                      </button>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-[#6B7280]">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F2F4F8] font-semibold text-[#374151]">
                        <Clock className="w-3 h-3" /> {statusLabel}
                      </span>
                    </div>

                    {/* Measurable target row: "0 PLN z 1000 PLN  |  +50 PLN" (Screenshot 5!) */}
                    {r.target_value ? (
                      <div className="flex items-center justify-between gap-3 pt-1">
                        <p className="text-xs font-bold text-[#111827]">
                          {r.current_value ?? 0} {r.unit}{' '}
                          <span className="font-normal text-[#6B7280]">
                            z {r.target_value} {r.unit}
                          </span>
                        </p>
                        <button
                          onClick={() => quickAddResolutionStep(r)}
                          className="px-5 py-2 rounded-full bg-[#EBF2FF] text-[#3B6EF6] text-xs font-bold hover:bg-[#DCE8FD] active:scale-95 transition-all cursor-pointer"
                        >
                          +{r.step_value ?? 1} {r.unit}
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-3 pt-1">
                        <p className="text-xs font-medium text-[#6B7280]">Postęp ogólny</p>
                        <button
                          onClick={() => quickAddResolutionStep(r)}
                          className="px-4 py-1.5 rounded-full bg-[#EBF2FF] text-[#3B6EF6] text-xs font-bold cursor-pointer"
                        >
                          +10%
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      <BottomSearchFab
        query={search}
        onQueryChange={setSearch}
        placeholder={viewMode === 'habits' ? 'Szukaj nawyków...' : 'Szukaj postanowień...'}
        onAdd={() => (viewMode === 'habits' ? setShowHabitModal(true) : setShowResModal(true))}
      />

      {/* HABIT PROGRESS ANALYTICS SHEET */}
      {showProgressModal && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
          <div className="w-full max-w-md rounded-[30px] bg-[#F6F7FB] p-4 space-y-4 shadow-2xl max-h-[88dvh] overflow-y-auto animate-fade-up">
            <div className="flex items-center justify-between">
              <button onClick={() => setShowProgressModal(false)} className="ios-circle-btn">
                <X className="w-4 h-4" />
              </button>
              <h3 className="text-[16px] font-bold text-[#111827]">Postępy</h3>
              <div className="w-10" />
            </div>

            <div className="p-1 rounded-full bg-[#EBEEF5] grid grid-cols-2 gap-1">
              <button
                onClick={() => setProgressMode('month')}
                className={`py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                  progressMode === 'month' ? 'bg-white text-[#111827] shadow-sm' : 'text-[#6B7280]'
                }`}
              >
                Miesiąc
              </button>
              <button
                onClick={() => setProgressMode('year')}
                className={`py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                  progressMode === 'year' ? 'bg-white text-[#111827] shadow-sm' : 'text-[#6B7280]'
                }`}
              >
                Rok
              </button>
            </div>

            {progressMode === 'month' ? (
              <>
                <div className="ios-card rounded-[26px] p-5 flex flex-col items-center text-center space-y-2.5">
                  <ProgressRing value={stats?.weekly_pct ?? 0} size={132} strokeWidth={11}>
                    <div className="text-center">
                      <p className="text-3xl font-extrabold text-[#111827]">{stats?.weekly_pct ?? 0}%</p>
                      <p className="text-[10px] font-medium text-[#6B7280]">regularności</p>
                    </div>
                  </ProgressRing>
                  <p className="text-base font-bold text-[#111827]">Konsekwencja wygrywa</p>
                  <p className="text-xs text-[#6B7280]">
                    Łącznie {pluralPl(stats?.total_checkins ?? 0, 'check-in', 'check-iny', 'check-inów')} • Najlepsza seria:{' '}
                    {pluralPl(stats?.best_streak ?? 0, 'dzień', 'dni', 'dni')}
                  </p>
                </div>

                <div className="ios-card rounded-[24px] p-4 space-y-3">
                  <p className="text-sm font-bold text-[#111827]">Ostatnie 14 dni</p>
                  <div className="grid grid-cols-7 gap-2">
                    {(stats?.days ?? []).map((pt) => {
                      const alpha = pt.pct === 0 ? 0.08 : 0.25 + (pt.pct / 100) * 0.75;
                      return (
                        <div
                          key={pt.date}
                          className="aspect-square rounded-xl flex items-center justify-center text-xs font-bold"
                          style={{
                            backgroundColor: `rgba(var(--accent-rgb), ${alpha})`,
                            color: pt.pct >= 50 ? '#FFFFFF' : 'var(--accent)',
                          }}
                        >
                          {Number(pt.date.slice(8, 10))}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div className="ios-card rounded-[22px] p-4 space-y-1">
                  <p className="text-2xl font-extrabold text-[#3B6EF6]">{stats?.best_streak ?? 0}</p>
                  <p className="text-xs font-semibold text-[#111827]">Najdłuższa seria</p>
                </div>
                <div className="ios-card rounded-[22px] p-4 space-y-1">
                  <p className="text-2xl font-extrabold text-[#3B6EF6]">{stats?.total_checkins ?? 0}</p>
                  <p className="text-xs font-semibold text-[#111827]">Wszystkie check-iny</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* RESOLUTION DETAIL MODAL */}
      {selectedRes && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
          <div className="w-full max-w-md rounded-[30px] bg-[#F6F7FB] p-5 space-y-4 shadow-2xl animate-fade-up">
            <div className="flex items-center justify-between">
              <button onClick={() => setSelectedRes(null)} className="ios-circle-btn">
                <X className="w-4 h-4" />
              </button>
              <button
                onClick={async () => {
                  await resolutionsApi.remove(selectedRes.id);
                  setSelectedRes(null);
                  onRefresh();
                }}
                className="ios-circle-btn !text-rose-500"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            <div className="text-center space-y-1">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[#3B6EF6] text-white text-2xl flex items-center justify-center">
                {AREA_EMOJIS[selectedRes.category] ?? '🎯'}
              </div>
              <h3 className="text-xl font-bold text-[#111827]">{selectedRes.title}</h3>
              <p className="text-xs text-[#6B7280]">
                {selectedRes.category} • {selectedRes.year}
              </p>
            </div>

            <div className="ios-card rounded-[26px] p-5 flex flex-col items-center space-y-3">
              <ProgressRing value={selectedRes.progress} size={140} strokeWidth={12}>
                <div className="text-center">
                  <p className="text-3xl font-extrabold text-[#111827]">{selectedRes.progress}%</p>
                  {selectedRes.target_value && (
                    <p className="text-[11px] text-[#6B7280]">
                      {selectedRes.current_value ?? 0} / {selectedRes.target_value} {selectedRes.unit}
                    </p>
                  )}
                </div>
              </ProgressRing>
            </div>

            <div className="space-y-2">
              <button
                onClick={async () => {
                  const updated = await resolutionsApi.update(selectedRes.id, {
                    progress: 100,
                    completed: true,
                    current_value: selectedRes.target_value ?? undefined,
                  });
                  setSelectedRes(updated);
                  onRefresh();
                }}
                className="w-full py-3.5 rounded-full bg-[#3B6EF6] text-white text-sm font-semibold shadow-md cursor-pointer"
              >
                Oznacz jako osiągnięte (100%)
              </button>
              <button
                onClick={() => quickAddResolutionStep(selectedRes)}
                className="w-full py-3 rounded-full bg-[#DCE8FD] text-[#2554D6] text-sm font-semibold cursor-pointer inline-flex items-center justify-center gap-1"
              >
                <Plus className="w-4 h-4" />
                {selectedRes.target_value
                  ? `Dodaj +${selectedRes.step_value ?? 1} ${selectedRes.unit}`
                  : 'Dodaj +10% postępu'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE HABIT MODAL */}
      {showHabitModal && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={handleCreateHabit}
            className="w-full max-w-md rounded-[30px] bg-[#F6F7FB] p-4 space-y-3.5 shadow-2xl max-h-[88dvh] overflow-y-auto animate-fade-up"
          >
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => setShowHabitModal(false)} className="ios-circle-btn">
                <X className="w-4 h-4" />
              </button>
              <h3 className="text-[16px] font-bold text-[#111827]">Nowy nawyk</h3>
              <button
                type="submit"
                className="w-9 h-9 rounded-full bg-[#3B6EF6] text-white flex items-center justify-center shadow-md cursor-pointer"
              >
                <Check className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>

            <input
              value={hTitle}
              onChange={(e) => setHTitle(e.target.value)}
              placeholder="Np. Pić wodę, Medytacja, Czytanie..."
              required
              className="w-full px-4 py-3.5 rounded-[18px] bg-white border border-[#DCE8FD] text-[15px] font-semibold"
            />

            <div className="ios-card rounded-[20px] p-3.5 space-y-2.5">
              <p className="text-xs font-semibold text-[#6B7280]">Ikona</p>
              <div className="grid grid-cols-6 gap-2">
                {HABIT_ICONS.map((ic) => (
                  <button
                    key={ic}
                    type="button"
                    onClick={() => setHIcon(ic)}
                    className={`h-10 rounded-full flex items-center justify-center text-lg cursor-pointer ${
                      hIcon === ic ? 'bg-[#3B6EF6] shadow-md scale-105' : 'bg-[#F4F6FA]'
                    }`}
                  >
                    {ic}
                  </button>
                ))}
              </div>
            </div>

            <div className="ios-card rounded-[20px] p-3.5 space-y-2.5">
              <p className="text-xs font-semibold text-[#6B7280]">Cel</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setHKind('boolean')}
                  className={`py-2.5 rounded-full text-xs font-semibold cursor-pointer ${
                    hKind === 'boolean' ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-[#F4F6FA] text-[#6B7280]'
                  }`}
                >
                  Tak / Nie
                </button>
                <button
                  type="button"
                  onClick={() => setHKind('counter')}
                  className={`py-2.5 rounded-full text-xs font-semibold cursor-pointer ${
                    hKind === 'counter' ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-[#F4F6FA] text-[#6B7280]'
                  }`}
                >
                  Ilość / Czas
                </button>
              </div>
              {hKind === 'counter' && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <input
                    type="number"
                    inputMode="numeric"
                    step="any"
                    min="1"
                    value={hTarget}
                    onChange={(e) => setHTarget(e.target.value)}
                    placeholder="Cel (np. 2000)"
                    className="px-3 py-2 rounded-xl bg-[#F6F7FB] text-xs font-bold"
                  />
                  <input
                    value={hUnit}
                    onChange={(e) => setHUnit(e.target.value)}
                    placeholder="Jednostka (ml / min)"
                    className="px-3 py-2 rounded-xl bg-[#F6F7FB] text-xs font-bold"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setHVisibility('shared')}
                  className={`py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                    hVisibility === 'shared' ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-[#F6F7FB] text-[#6B7280]'
                  }`}
                >
                  💕 Wspólne wyzwanie
                </button>
                <button
                  type="button"
                  onClick={() => setHVisibility('private')}
                  className={`py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                    hVisibility === 'private' ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-[#F6F7FB] text-[#6B7280]'
                  }`}
                >
                  🔒 Prywatny
                </button>
              </div>

              {hVisibility === 'shared' && (
                <input
                  type="number"
                  inputMode="numeric"
                  step="1"
                  min="1"
                  value={hChallengeDays}
                  onChange={(e) => setHChallengeDays(e.target.value)}
                  placeholder="Długość wyzwania w dniach (np. 30)"
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F7FB] text-xs"
                />
              )}
            </div>
          </form>
        </div>
      )}

      {/* CREATE RESOLUTION MODAL (with measurable target like Save 1.000 PLN!) */}
      {showResModal && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={handleCreateResolution}
            className="w-full max-w-md rounded-[30px] bg-[#F6F7FB] p-4 space-y-3.5 shadow-2xl max-h-[88dvh] overflow-y-auto animate-fade-up"
          >
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => setShowResModal(false)} className="ios-circle-btn">
                <X className="w-4 h-4" />
              </button>
              <h3 className="text-[16px] font-bold text-[#111827]">Nowe postanowienie</h3>
              <button
                type="submit"
                className="w-9 h-9 rounded-full bg-[#3B6EF6] text-white flex items-center justify-center shadow-md cursor-pointer"
              >
                <Check className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>

            <input
              value={rTitle}
              onChange={(e) => setRTitle(e.target.value)}
              placeholder="Np. Oszczędzić 1.000 PLN, Przeczytać 24 książki..."
              required
              className="w-full px-4 py-3.5 rounded-[18px] bg-white border border-[#DCE8FD] text-[15px] font-semibold"
            />

            <div className="ios-card rounded-[20px] p-3.5 space-y-2.5">
              <p className="text-xs font-semibold text-[#6B7280]">Obszar życia</p>
              <div className="flex flex-wrap gap-1.5">
                {RES_AREAS.map((area) => (
                  <button
                    key={area}
                    type="button"
                    onClick={() => setRArea(area)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                      rArea === area ? 'bg-[#3B6EF6] text-white' : 'bg-[#F4F6FA] text-[#374151]'
                    }`}
                  >
                    {AREA_EMOJIS[area]} {area}
                  </button>
                ))}
              </div>
            </div>

            <div className="ios-card rounded-[20px] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#111827]">Mierzalny cel (np. PLN, książki)</span>
                <button
                  type="button"
                  onClick={() => setRHasTarget((v) => !v)}
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${
                    rHasTarget ? 'bg-[#3B6EF6]' : 'bg-[#D1D5DB]'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      rHasTarget ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
              {rHasTarget && (
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] font-semibold text-[#6B7280]">Cel</label>
                    <input
                      type="number"
                      inputMode="numeric"
                      step="any"
                      min="1"
                      value={rTargetVal}
                      onChange={(e) => setRTargetVal(e.target.value)}
                      className="w-full mt-0.5 px-2.5 py-2 rounded-xl bg-[#F6F7FB] text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-[#6B7280]">Krok (+)</label>
                    <input
                      type="number"
                      inputMode="numeric"
                      step="any"
                      min="1"
                      value={rStepVal}
                      onChange={(e) => setRStepVal(e.target.value)}
                      className="w-full mt-0.5 px-2.5 py-2 rounded-xl bg-[#F6F7FB] text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-[#6B7280]">Jednostka</label>
                    <input
                      value={rUnit}
                      onChange={(e) => setRUnit(e.target.value)}
                      placeholder="PLN"
                      className="w-full mt-0.5 px-2.5 py-2 rounded-xl bg-[#F6F7FB] text-xs font-bold"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setRVisibility('shared')}
                  className={`py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                    rVisibility === 'shared' ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-[#F6F7FB] text-[#6B7280]'
                  }`}
                >
                  💕 Wspólny cel
                </button>
                <button
                  type="button"
                  onClick={() => setRVisibility('private')}
                  className={`py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                    rVisibility === 'private' ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-[#F6F7FB] text-[#6B7280]'
                  }`}
                >
                  🔒 Prywatny
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
