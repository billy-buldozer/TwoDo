import { useMemo, useState, type FormEvent } from 'react';
import confetti from 'canvas-confetti';
import {
  Calendar,
  Check,
  Flame,
  Gift,
  Minus,
  MoreHorizontal,
  Plus,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { challengesApi } from '../lib/api';
import { pluralPl, toLocalDateISO } from '../lib/pastels';
import type {
  ChallengeItem,
  ChallengeMode,
  ChallengeTimeframe,
  User,
  Visibility,
} from '../types';
import { BottomSearchFab, ProgressRing, ViewHeader } from './PlanawayUI';

interface ChallengesViewProps {
  listId?: number;
  listTitle?: string;
  items: ChallengeItem[];
  user: User;
  partner: User | null;
  onRefresh: () => void;
  onBack: () => void;
  onEditList?: () => void;
}

const EMOJI_CHOICES = ['🏆', '🏃', '🚶', '💪', '📚', '🥗', '💧', '🧘', '🎯', '🔥', '💕', '✈️'];
const UNIT_CHIPS = ['km', 'min', 'dni', 'razy', 'stron', 'zł'];

function formatCountdown(dueDate: string | null, timeframe: ChallengeTimeframe, todayISO: string) {
  if (!dueDate) {
    return timeframe === 'daily'
      ? { label: '⚡ Jednodniowe', tone: 'bg-amber-100 text-amber-700' }
      : { label: 'Bez terminu', tone: 'bg-[#F2F4F8] text-[#6B7280]' };
  }
  const today = new Date(`${todayISO}T12:00:00`);
  const target = new Date(`${dueDate}T12:00:00`);
  const diff = Math.round((target.getTime() - today.getTime()) / 86400000);
  if (diff < 0) return { label: `Po terminie (${Math.abs(diff)}d)`, tone: 'bg-rose-100 text-rose-600' };
  if (diff === 0) return { label: '⚡ Dziś!', tone: 'bg-amber-100 text-amber-700' };
  if (diff === 1) return { label: 'Jutro', tone: 'bg-[#DCE8FD] text-[#2554D6]' };
  if (timeframe === 'yearly') {
    return { label: `Do końca ${dueDate.slice(0, 4)} • ${pluralPl(diff, 'dzień', 'dni', 'dni')}`, tone: 'bg-[#EBF2FF] text-[#3B6EF6]' };
  }
  return { label: `Za ${pluralPl(diff, 'dzień', 'dni', 'dni')}`, tone: 'bg-[#EBF2FF] text-[#3B6EF6]' };
}

function formatNum(v: number): string {
  return Number.isInteger(v) ? String(v) : v.toFixed(1).replace(/\.0$/, '');
}

export function ChallengesView({
  listId,
  listTitle,
  items,
  user,
  partner,
  onRefresh,
  onBack,
  onEditList,
}: ChallengesViewProps) {
  const todayISO = toLocalDateISO();
  const currentYearEnd = `${todayISO.slice(0, 4)}-12-31`;

  const [filter, setFilter] = useState<'active' | 'daily' | 'yearly' | 'partner' | 'done'>('active');
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<ChallengeItem | null>(null);

  // Modal form state
  const [title, setTitle] = useState('');
  const [emoji, setEmoji] = useState('🏆');
  const [timeframe, setTimeframe] = useState<ChallengeTimeframe>('daily');
  const [mode, setMode] = useState<ChallengeMode>('couple');
  const [dueDate, setDueDate] = useState(todayISO);
  const [hasTarget, setHasTarget] = useState(false);
  const [targetValue, setTargetValue] = useState('5');
  const [stepValue, setStepValue] = useState('1');
  const [unit, setUnit] = useState('km');
  const [reward, setReward] = useState('');
  const [notes, setNotes] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('shared');
  const [saving, setSaving] = useState(false);

  const activeItems = useMemo(() => items.filter((i) => !i.completed), [items]);
  const doneItems = useMemo(() => items.filter((i) => i.completed), [items]);
  const pct = items.length ? Math.round((doneItems.length / items.length) * 100) : 0;

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (filter === 'active' && item.completed) return false;
      if (filter === 'daily' && (item.completed || (item.timeframe !== 'daily' && item.due_date !== todayISO))) {
        return false;
      }
      if (filter === 'yearly' && (item.completed || item.timeframe !== 'yearly')) return false;
      if (filter === 'partner' && (item.completed || item.mode === 'solo')) return false;
      if (filter === 'done' && !item.completed) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          item.title.toLowerCase().includes(q) ||
          (item.reward ?? '').toLowerCase().includes(q) ||
          (item.notes ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, filter, search, todayISO]);

  const fireCelebration = () => {
    confetti({
      particleCount: 55,
      spread: 65,
      origin: { y: 0.72 },
      colors: ['#3B6EF6', '#EC4899', '#F59E0B', '#10B981'],
    });
  };

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setEmoji('🏆');
    setTimeframe('daily');
    setMode('couple');
    setDueDate(todayISO);
    setHasTarget(false);
    setTargetValue('5');
    setStepValue('1');
    setUnit('km');
    setReward('');
    setNotes('');
    setVisibility('shared');
    setShowModal(true);
  };

  const openEdit = (item: ChallengeItem) => {
    setEditing(item);
    setTitle(item.title);
    setEmoji(item.emoji || '🏆');
    setTimeframe(item.timeframe);
    setMode(item.mode);
    setDueDate(item.due_date ?? todayISO);
    setHasTarget(item.target_value !== null);
    setTargetValue(item.target_value !== null ? String(item.target_value) : '5');
    setStepValue(String(item.step_value || 1));
    setUnit(item.unit ?? 'km');
    setReward(item.reward ?? '');
    setNotes(item.notes ?? '');
    setVisibility(item.visibility);
    setShowModal(true);
  };

  const applyTimeframe = (next: ChallengeTimeframe) => {
    setTimeframe(next);
    if (next === 'daily') setDueDate(todayISO);
    else if (next === 'yearly') setDueDate(currentYearEnd);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const parsedTarget = hasTarget ? Math.max(0.01, Number(targetValue.replace(',', '.')) || 1) : null;
      const parsedStep = Math.max(0.01, Number(stepValue.replace(',', '.')) || 1);
      const payload = {
        title: title.trim(),
        emoji,
        timeframe,
        mode,
        due_date: dueDate || null,
        target_value: parsedTarget,
        step_value: parsedStep,
        unit: hasTarget ? unit.trim() || null : null,
        reward: reward.trim() || null,
        notes: notes.trim() || null,
        visibility: mode === 'solo' ? visibility : ('shared' as Visibility),
        list_id: listId ?? null,
      };
      if (editing) {
        await challengesApi.update(editing.id, payload);
      } else {
        await challengesApi.create(payload);
      }
      setShowModal(false);
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleComplete = async (item: ChallengeItem) => {
    const nextDone = !item.completed;
    await challengesApi.update(item.id, { completed: nextDone });
    if (nextDone) fireCelebration();
    onRefresh();
  };

  const handleStep = async (item: ChallengeItem, delta: number) => {
    const nextVal = Math.max(0, Number((item.current_value + delta).toFixed(2)));
    const willComplete = !item.completed && item.target_value !== null && nextVal >= item.target_value;
    await challengesApi.update(item.id, { current_value: nextVal });
    if (willComplete) fireCelebration();
    onRefresh();
  };

  const getModeBadge = (item: ChallengeItem) => {
    if (item.mode === 'couple') return '💕 Wspólne';
    if (item.mode === 'for_partner') {
      if (item.owner_id === user.id) {
        return `🎯 Dla ${partner?.display_name ?? 'partnera'}`;
      }
      return `🎯 Od ${partner?.display_name ?? 'partnera'}`;
    }
    return item.visibility === 'private' ? '🔒 Tylko moje' : `🙋 ${item.owner_id === user.id ? user.display_name : partner?.display_name ?? 'Partner'}`;
  };

  return (
    <div className="space-y-4 pb-20 animate-fade-up">
      <ViewHeader
        title={listTitle || 'Wyzwania'}
        onBack={onBack}
        right={
          onEditList && (
            <button onClick={onEditList} className="ios-circle-btn" title="Ustawienia listy">
              <MoreHorizontal className="w-5 h-5" />
            </button>
          )
        }
      />

      {/* Summary Progress Card */}
      <div className="ios-inset rounded-[24px] p-4 flex items-center gap-4">
        <ProgressRing value={pct} size={56} strokeWidth={5}>
          <Trophy className="w-5 h-5 text-[#3B6EF6]" />
        </ProgressRing>
        <div className="flex-1 min-w-0 space-y-1">
          <p className="text-[15px] font-bold text-[#111827]">
            {pluralPl(activeItems.length, 'aktywne wyzwanie', 'aktywne wyzwania', 'aktywnych wyzwań')}
          </p>
          <p className="text-xs text-[#6B7280]">
            {doneItems.length > 0
              ? `Zaliczono ${pluralPl(doneItems.length, 'wyzwanie', 'wyzwania', 'wyzwań')} 🏆`
              : 'Wyznacz wyzwanie na dziś albo do końca roku!'}
          </p>
          <div className="h-1.5 rounded-full bg-[#E5EAF4] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#3B6EF6] transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {([
          ['active', `Aktywne (${activeItems.length})`],
          ['daily', '⚡ Dziś'],
          ['yearly', '🎆 Do końca roku'],
          ['partner', '💕 Wspólne'],
          ['done', `🏆 Zaliczone (${doneItems.length})`],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 transition-all cursor-pointer ${
              filter === key ? 'bg-[#3B6EF6] text-white shadow-sm' : 'bg-white text-[#6B7280] border border-slate-200/70'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Challenges List */}
      {filtered.length === 0 ? (
        <div className="ios-card rounded-[24px] p-8 text-center space-y-1.5">
          <Flame className="w-8 h-8 text-[#3B6EF6]/50 mx-auto" />
          <p className="text-sm font-semibold text-[#374151]">Brak wyzwań w tej zakładce</p>
          <p className="text-xs text-[#9CA3AF]">
            Dodaj wyzwanie na dziś (np. 5 km spaceru) albo cel do końca roku przyciskiem +.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((item) => {
            const cd = formatCountdown(item.due_date, item.timeframe, todayISO);
            const itemPct = item.target_value
              ? Math.min(100, Math.round((item.current_value / item.target_value) * 100))
              : item.completed
                ? 100
                : 0;

            return (
              <div
                key={item.id}
                className={`ios-card rounded-[22px] p-3.5 space-y-2.5 transition-all ${
                  item.completed ? 'opacity-75' : ''
                }`}
              >
                <div className="flex items-start gap-3">
                  <button
                    onClick={() => handleToggleComplete(item)}
                    className={`mt-0.5 w-7 h-7 rounded-full border-2 flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                      item.completed
                        ? 'bg-[#3B6EF6] border-[#3B6EF6] text-white'
                        : 'border-[#3B6EF6]/60 bg-white'
                    }`}
                    title={item.completed ? 'Cofnij zaliczenie' : 'Zalicz wyzwanie'}
                  >
                    {item.completed && <Check className="w-4 h-4 stroke-[3]" />}
                  </button>

                  <button onClick={() => openEdit(item)} className="flex-1 min-w-0 text-left cursor-pointer">
                    <div className="flex items-center gap-1.5">
                      <span className="text-base leading-none">{item.emoji}</span>
                      <p
                        className={`text-[15px] font-bold leading-snug ${
                          item.completed ? 'line-through text-[#9CA3AF]' : 'text-[#111827]'
                        }`}
                      >
                        {item.title}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${cd.tone}`}>
                        {cd.label}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#F4F6FA] text-[#4B5563] text-[10px] font-semibold">
                        {getModeBadge(item)}
                      </span>
                      {item.reward && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FCE8EE] text-[#B92D53] text-[10px] font-semibold">
                          <Gift className="w-2.5 h-2.5" /> {item.reward}
                        </span>
                      )}
                    </div>

                    {item.notes && <p className="text-xs text-[#6B7280] mt-1.5 line-clamp-2">{item.notes}</p>}
                  </button>
                </div>

                {/* Numeric progress bar + quick -/+ buttons */}
                {item.target_value !== null && (
                  <div className="pl-10 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-[#3B6EF6]">
                        {formatNum(item.current_value)} / {formatNum(item.target_value)}{' '}
                        {item.unit ? item.unit : ''}
                      </span>
                      <span className="text-[#9CA3AF]">{itemPct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#E8ECF4] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#3B6EF6] transition-all duration-300"
                        style={{ width: `${itemPct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-end gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => handleStep(item, -item.step_value)}
                        disabled={item.current_value <= 0}
                        className="h-7 px-2.5 rounded-full bg-[#F2F4F8] text-[#374151] disabled:opacity-40 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" /> {formatNum(item.step_value)}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStep(item, item.step_value)}
                        className="h-7 px-3 rounded-full bg-[#DCE8FD] text-[#2554D6] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" /> {formatNum(item.step_value)} {item.unit || ''}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <BottomSearchFab
        query={search}
        onQueryChange={setSearch}
        placeholder="Szukaj wyzwań..."
        onAdd={openCreate}
      />

      {/* CREATE / EDIT CHALLENGE MODAL */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-3">
          <form
            onSubmit={handleSave}
            className="w-full max-w-md rounded-[30px] bg-[#F6F7FB] shadow-2xl max-h-[86dvh] flex flex-col overflow-hidden animate-fade-up"
          >
            <div className="px-4 pt-4 pb-3 flex items-center justify-between border-b border-slate-200/60 shrink-0">
              <button type="button" onClick={() => setShowModal(false)} className="ios-circle-btn">
                <X className="w-4 h-4" />
              </button>
              <h3 className="text-[16px] font-bold text-[#111827]">
                {editing ? 'Edytuj wyzwanie' : 'Nowe wyzwanie'}
              </h3>
              <div className="flex items-center gap-2">
                {editing && (
                  <button
                    type="button"
                    onClick={async () => {
                      await challengesApi.remove(editing.id);
                      setShowModal(false);
                      onRefresh();
                    }}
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

            <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Np. Dziś 5 km na pieszo, Przeczytać 20 książek..."
                required
                className="w-full px-4 py-3.5 rounded-[18px] bg-white border border-[#DCE8FD] text-base font-semibold text-[#111827] focus:outline-none"
              />

              {/* Emoji Picker */}
              <div className="ios-card rounded-[20px] p-3 flex items-center justify-between gap-1 overflow-x-auto no-scrollbar">
                {EMOJI_CHOICES.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setEmoji(em)}
                    className={`w-9 h-9 rounded-full text-lg flex items-center justify-center shrink-0 cursor-pointer ${
                      emoji === em ? 'bg-[#DCE8FD] ring-2 ring-[#3B6EF6]' : 'hover:bg-[#F4F6FA]'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>

              {/* Timeframe + Due Date */}
              <div className="ios-card rounded-[20px] p-3.5 space-y-2.5">
                <p className="text-xs font-semibold text-[#6B7280]">Czas trwania</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    ['daily', '⚡ Na dziś'],
                    ['custom', '📅 Do daty'],
                    ['yearly', '🎆 Do końca roku'],
                  ] as const).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => applyTimeframe(k)}
                      className={`py-2 px-1 rounded-xl text-[11px] font-bold cursor-pointer ${
                        timeframe === k ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-[#F6F7FB] text-[#6B7280]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-xs font-medium text-[#6B7280] inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#3B6EF6]" /> Termin
                  </span>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="px-3 py-1.5 rounded-xl bg-[#F6F7FB] text-sm font-semibold text-[#111827]"
                  />
                </div>
              </div>

              {/* Who is the challenge for? */}
              <div className="ios-card rounded-[20px] p-3.5 space-y-2.5">
                <p className="text-xs font-semibold text-[#6B7280]">Dla kogo jest wyzwanie?</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    ['couple', '💕 Wspólne'],
                    ['for_partner', `🎯 Dla ${partner?.display_name ?? 'partnera'}`],
                    ['solo', '🙋 Dla mnie'],
                  ] as const).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setMode(k)}
                      className={`py-2 px-1.5 rounded-xl text-[11px] font-bold truncate cursor-pointer ${
                        mode === k ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-[#F6F7FB] text-[#6B7280]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                {mode === 'solo' && (
                  <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setVisibility('shared')}
                      className={`py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                        visibility === 'shared' ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-[#F6F7FB] text-[#6B7280]'
                      }`}
                    >
                      👀 Widoczne dla partnera
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisibility('private')}
                      className={`py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                        visibility === 'private' ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-[#F6F7FB] text-[#6B7280]'
                      }`}
                    >
                      🔒 Prywatne
                    </button>
                  </div>
                )}
              </div>

              {/* Optional Numeric Target */}
              <div className="ios-card rounded-[20px] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-[#111827]">Cel liczbowy (np. 5 km)</p>
                    <p className="text-[11px] text-[#6B7280]">Śledź postęp przyciskami + / −</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setHasTarget((v) => !v)}
                    className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${
                      hasTarget ? 'bg-[#3B6EF6]' : 'bg-[#E5E7EB]'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                        hasTarget ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {hasTarget && (
                  <div className="space-y-2 pt-1">
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="text-[10px] font-semibold text-[#6B7280]">Cel</label>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="any"
                          min="0"
                          value={targetValue}
                          onChange={(e) => setTargetValue(e.target.value)}
                          className="w-full mt-0.5 px-2.5 py-2 rounded-xl bg-[#F6F7FB] text-sm font-bold text-[#111827]"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-semibold text-[#6B7280]">Krok (+)</label>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="any"
                          min="0"
                          value={stepValue}
                          onChange={(e) => setStepValue(e.target.value)}
                          className="w-full mt-0.5 px-2.5 py-2 rounded-xl bg-[#F6F7FB] text-sm font-bold text-[#111827]"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-semibold text-[#6B7280]">Jednostka</label>
                        <input
                          value={unit}
                          onChange={(e) => setUnit(e.target.value)}
                          placeholder="km"
                          className="w-full mt-0.5 px-2.5 py-2 rounded-xl bg-[#F6F7FB] text-sm font-bold text-[#111827]"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {UNIT_CHIPS.map((u) => (
                        <button
                          key={u}
                          type="button"
                          onClick={() => setUnit(u)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                            unit === u ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-[#F6F7FB] text-[#6B7280]'
                          }`}
                        >
                          {u}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Reward + Notes */}
              <div className="ios-card rounded-[20px] p-3.5 space-y-2.5">
                <input
                  value={reward}
                  onChange={(e) => setReward(e.target.value)}
                  placeholder="🎁 Nagroda / zakład (opcjonalnie, np. masaż, lody)"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F6F7FB] text-sm text-[#111827]"
                />
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  placeholder="Szczegóły lub zasady wyzwania..."
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F6F7FB] text-sm text-[#111827] resize-none"
                />
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
