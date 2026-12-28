import { useMemo, useState, type FormEvent } from 'react';
import {
  Calendar as CalendarIcon,
  Check,
  Clock,
  Heart,
  History,
  Lock,
  MoreHorizontal,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { tasksApi } from '../lib/api';
import { pluralPl, pluralWord, toLocalDateISO } from '../lib/pastels';
import type { TaskItem, User, Visibility } from '../types';
import { BottomSearchFab, ProgressRing, ViewHeader } from './PlanawayUI';

interface TasksViewProps {
  mode: 'daily' | 'checklist';
  listId?: number;
  listTitle?: string;
  isFirstOfKind?: boolean;
  carryOverUnfinished?: boolean;
  weekStartsOn?: 'monday' | 'sunday';
  tasks: TaskItem[];
  user: User;
  partner: User | null;
  onRefresh: () => void;
  onBack?: () => void;
  onEditList?: () => void;
}

const WEEKDAY_LETTERS_MON = ['P', 'W', 'Ś', 'C', 'P', 'S', 'N'];
const WEEKDAY_LETTERS_SUN = ['N', 'P', 'W', 'Ś', 'C', 'P', 'S'];

function getCurrentWeekDates(
  anchorISO: string,
  weekStartsOn: 'monday' | 'sunday' = 'monday',
): { iso: string; dayNum: number; letter: string }[] {
  const anchor = new Date(`${anchorISO}T12:00:00`);
  const day = anchor.getDay();
  const diffToStart = weekStartsOn === 'sunday' ? -day : day === 0 ? -6 : 1 - day;
  const start = new Date(anchor);
  start.setDate(anchor.getDate() + diffToStart);
  const letters = weekStartsOn === 'sunday' ? WEEKDAY_LETTERS_SUN : WEEKDAY_LETTERS_MON;

  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return {
      iso: toLocalDateISO(d),
      dayNum: d.getDate(),
      letter: letters[i],
    };
  });
}

export function TasksView({
  mode,
  listId,
  listTitle,
  isFirstOfKind = true,
  carryOverUnfinished = true,
  weekStartsOn = 'monday',
  tasks,
  onRefresh,
  onBack,
  onEditList,
}: TasksViewProps) {
  const todayISO = toLocalDateISO();
  const [selectedDate, setSelectedDate] = useState(todayISO);
  const [visFilter, setVisFilter] = useState<'all' | Visibility>('all');
  const [search, setSearch] = useState('');
  const [showCompletedModal, setShowCompletedModal] = useState(false);
  const [completedRange, setCompletedRange] = useState<'all' | 'today' | '7d' | '30d'>('all');

  // Task Info Modal (Create / Edit)
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [dueDate, setDueDate] = useState(todayISO);
  const [visibility, setVisibility] = useState<Visibility>('shared');
  const [highlighted, setHighlighted] = useState(false);
  const [subtaskText, setSubtaskText] = useState('');
  const [saving, setSaving] = useState(false);

  const weekDays = useMemo(() => getCurrentWeekDates(selectedDate, weekStartsOn), [selectedDate, weekStartsOn]);

  const listKey = listId ? `list:${listId}` : mode === 'checklist' ? 'Checklista' : 'Codzienne';

  const matchesList = (t: TaskItem) => {
    if (listId) {
      if (t.list_name === listKey) return true;
      if (isFirstOfKind && !t.list_name.startsWith('list:')) {
        return mode === 'checklist' ? t.list_name === 'Checklista' : t.list_name !== 'Checklista';
      }
      return false;
    }
    return mode === 'checklist' ? t.list_name === 'Checklista' : t.list_name !== 'Checklista';
  };

  const listTasks = useMemo(() => {
    const sevenDaysAgo = toLocalDateISO(new Date(Date.now() - 7 * 86400000));
    return tasks.filter((t) => {
      if (!matchesList(t)) return false;
      if (mode === 'daily') {
        if (t.due_date && t.due_date !== selectedDate) {
          // Carry over unfinished tasks from last 7 days onto Today if enabled in List Info!
          const isCarryOver =
            carryOverUnfinished &&
            selectedDate === todayISO &&
            !t.completed &&
            t.due_date < todayISO &&
            t.due_date >= sevenDaysAgo;
          if (!isCarryOver) return false;
        }
      }
      if (visFilter !== 'all' && t.visibility !== visFilter) return false;
      if (search.trim() && !t.title.toLowerCase().includes(search.trim().toLowerCase())) return false;
      return true;
    });
  }, [tasks, mode, selectedDate, visFilter, search, listKey, isFirstOfKind, carryOverUnfinished, todayISO]);

  const totalCount = listTasks.length;
  const doneCount = listTasks.filter((t) => t.completed).length;
  const leftCount = totalCount - doneCount;
  const pct = totalCount ? Math.round((doneCount / totalCount) * 100) : 0;

  const selectedDayTitle = useMemo(() => {
    const d = new Date(`${selectedDate}T12:00:00`);
    const label = new Intl.DateTimeFormat('pl-PL', { weekday: 'long' }).format(d);
    return label.charAt(0).toUpperCase() + label.slice(1);
  }, [selectedDate]);

  const completedHistory = useMemo(() => {
    const now = Date.now();
    return tasks
      .filter((t) => t.completed)
      .filter((t) => {
        if (completedRange === 'all') return true;
        const ts = t.completed_at ? new Date(t.completed_at).getTime() : new Date(t.updated_at).getTime();
        if (completedRange === 'today') return toLocalDateISO(new Date(ts)) === todayISO;
        if (completedRange === '7d') return now - ts <= 7 * 86400000;
        return now - ts <= 30 * 86400000;
      });
  }, [tasks, completedRange, todayISO]);

  const openCreateModal = () => {
    setEditingTask(null);
    setTitle('');
    setNotes('');
    setDueDate(mode === 'daily' ? selectedDate : '');
    setVisibility('shared');
    setHighlighted(false);
    setSubtaskText('');
    setShowModal(true);
  };

  const openEditModal = (t: TaskItem) => {
    setEditingTask(t);
    setTitle(t.title);
    setNotes(t.notes ?? '');
    setDueDate(t.due_date ?? '');
    setVisibility(t.visibility);
    setHighlighted(t.priority === 'high');
    setSubtaskText(t.subtasks.map((s) => s.title).join('\n'));
    setShowModal(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const subtasks = subtaskText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line, i) => ({
          id: editingTask?.subtasks[i]?.id ?? `st-${Date.now()}-${i}`,
          title: line,
          done: editingTask?.subtasks[i]?.done ?? false,
        }));

      const payload = {
        title: title.trim(),
        notes: notes.trim() || null,
        list_name: listKey,
        due_date: mode === 'daily' ? dueDate || selectedDate : dueDate || null,
        visibility,
        priority: (highlighted ? 'high' : 'medium') as 'high' | 'medium',
        color: (highlighted ? 'sky' : 'butter') as 'sky' | 'butter',
        subtasks,
      };

      if (editingTask) {
        await tasksApi.update(editingTask.id, payload);
      } else {
        await tasksApi.create(payload);
      }
      setShowModal(false);
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (t: TaskItem) => {
    await tasksApi.update(t.id, { completed: !t.completed });
    onRefresh();
  };

  const handleDelete = async (id: number) => {
    await tasksApi.remove(id);
    setShowModal(false);
    onRefresh();
  };

  return (
    <div className="space-y-4 pb-20 animate-fade-up">
      <ViewHeader
        title={listTitle || (mode === 'daily' ? 'Zadania codzienne' : 'Checklista')}
        onBack={onBack}
        right={
          <>
            {mode === 'daily' && (
              <button
                onClick={() => setSelectedDate(todayISO)}
                className="h-9 px-3 rounded-full ios-glass text-xs font-semibold text-[#3B6EF6] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>{selectedDate.slice(8, 10)}/{selectedDate.slice(5, 7)}</span>
                <CalendarIcon className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={() => setShowCompletedModal(true)}
              className="ios-circle-btn"
              title="Historia ukończonych"
            >
              <History className="w-4 h-4" />
            </button>
            {onEditList && (
              <button onClick={onEditList} className="ios-circle-btn" title="Ustawienia listy">
                <MoreHorizontal className="w-5 h-5" />
              </button>
            )}
          </>
        }
      />

      {/* Big Weekday Title + 7-Day Strip for Daily Tasks (Planaway exact layout) */}
      {mode === 'daily' && (
        <div className="space-y-3">
          <h2 className="text-[30px] font-bold text-[#111827] tracking-tight leading-none px-1">
            {selectedDayTitle}
          </h2>
          <div className="grid grid-cols-7 gap-1 px-0.5">
            {weekDays.map((d) => {
              const isSelected = d.iso === selectedDate;
              const dayTasks = tasks.filter((t) => t.due_date === d.iso && t.list_name !== 'Checklista');
              const allDone = dayTasks.length > 0 && dayTasks.every((t) => t.completed);
              return (
                <button
                  key={d.iso}
                  onClick={() => setSelectedDate(d.iso)}
                  className={`flex flex-col items-center py-2 rounded-2xl transition-all cursor-pointer ${
                    isSelected ? 'bg-[#3B6EF6] text-white shadow-md shadow-[#3B6EF6]/30' : 'text-[#374151]'
                  }`}
                >
                  <span className={`text-[10px] font-semibold ${isSelected ? 'text-white/80' : 'text-[#9CA3AF]'}`}>
                    {d.letter}
                  </span>
                  <span className="text-[15px] font-bold mt-0.5">{d.dayNum}</span>
                  <span className="mt-1 h-2 flex items-center justify-center">
                    {allDone ? (
                      <Check className={`w-2.5 h-2.5 stroke-[3] ${isSelected ? 'text-white' : 'text-[#3B6EF6]'}`} />
                    ) : dayTasks.length > 0 ? (
                      <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-white' : 'bg-[#3B6EF6]'}`} />
                    ) : (
                      <span className={`w-3 h-[2px] rounded-full ${isSelected ? 'bg-white/40' : 'bg-[#E5E7EB]'}`} />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Planaway Progress Ring Summary Card */}
      <section className="ios-inset rounded-[24px] p-4 flex items-center gap-4">
        <ProgressRing value={pct} size={56} strokeWidth={5}>
          <span className="text-sm font-bold text-[#3B6EF6]">{doneCount}</span>
        </ProgressRing>
        <div className="flex-1 min-w-0 space-y-1.5">
          <p className="text-[15px] font-bold text-[#111827]">
            {doneCount} z {totalCount} ukończonych
          </p>
          <p className="text-xs font-medium text-[#6B7280]">
            {leftCount === 0 && totalCount > 0
              ? 'Wszystko zrobione!'
              : `${pluralWord(leftCount, 'Pozostało', 'Pozostały', 'Pozostało')} ${pluralPl(leftCount, 'zadanie', 'zadania', 'zadań')}${mode === 'daily' ? ` na ${selectedDayTitle.toLowerCase()}` : ''}.`}
          </p>
          <div className="h-1.5 rounded-full bg-[#E5EAF4] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#3B6EF6] transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </section>

      {/* Filter pills: All / Shared / Private */}
      <div className="flex items-center justify-between px-1">
        <p className="text-xs font-semibold text-[#6B7280]">
          {mode === 'daily' ? 'Lista na dziś' : 'Checklista'}{' '}
          <span className="text-[#9CA3AF] ml-1">zostało {leftCount}</span>
        </p>
        <div className="flex items-center gap-1">
          {(['all', 'shared', 'private'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setVisFilter(f)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                visFilter === f
                  ? 'bg-[#DCE8FD] text-[#2554D6]'
                  : 'bg-white text-[#6B7280] border border-slate-200/70'
              }`}
            >
              {f === 'all' ? 'Wszystkie' : f === 'shared' ? '💕 Wspólne' : '🔒 Prywatne'}
            </button>
          ))}
        </div>
      </div>

      {/* Planaway Task Rows (Crisp White + Ice Blue Highlighted Rows) */}
      <div className="space-y-2">
        {listTasks.length === 0 ? (
          <div className="ios-card rounded-[22px] p-8 text-center space-y-1.5">
            <p className="text-sm font-semibold text-[#374151]">Brak zadań na tej liście</p>
            <p className="text-xs text-[#9CA3AF]">Kliknij niebieski przycisk + poniżej, aby dodać pierwsze.</p>
          </div>
        ) : (
          listTasks.map((t) => {
            const isHighlighted = t.priority === 'high' && !t.completed;
            return (
              <div
                key={t.id}
                className={`rounded-[18px] px-3.5 py-3 flex items-center gap-3 transition-all border ${
                  isHighlighted
                    ? 'bg-[#DCE8FD] border-[#C5DAFC]'
                    : 'bg-white border-slate-200/60 shadow-[0_1px_4px_rgba(15,23,42,0.03)]'
                }`}
              >
                <button
                  onClick={() => handleToggle(t)}
                  className={`w-6 h-6 rounded-full border-[2px] flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                    t.completed
                      ? 'bg-[#3B6EF6] border-[#3B6EF6] text-white'
                      : 'bg-white/90 border-[#3B6EF6]/65 hover:border-[#3B6EF6]'
                  }`}
                >
                  {t.completed && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </button>

                <button
                  onClick={() => openEditModal(t)}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                >
                  <p
                    className={`text-[15px] font-medium leading-snug truncate ${
                      t.completed ? 'line-through text-[#9CA3AF]' : 'text-[#111827]'
                    }`}
                  >
                    {t.title}
                  </p>
                  {(t.subtasks.length > 0 || t.notes) && (
                    <p className="text-[11px] text-[#6B7280] mt-0.5 truncate">
                      {t.subtasks.length > 0
                        ? `${t.subtasks.filter((s) => s.done).length}/${t.subtasks.length} ${pluralWord(t.subtasks.length, 'podzadanie', 'podzadania', 'podzadań')}`
                        : t.notes}
                    </p>
                  )}
                </button>

                <span className="text-xs opacity-70 shrink-0" title={t.visibility === 'shared' ? 'Wspólne' : 'Prywatne'}>
                  {t.visibility === 'shared' ? (
                    <Heart className="w-3.5 h-3.5 text-[#3B6EF6]/60" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-[#9CA3AF]" />
                  )}
                </span>
              </div>
            );
          })
        )}
      </div>

      {/* Floating Bottom Search Pill + Blue + FAB */}
      <BottomSearchFab
        query={search}
        onQueryChange={setSearch}
        placeholder="Szukaj zadań..."
        onAdd={openCreateModal}
      />

      {/* PLANAWAY TASK INFO MODAL (iOS-safe sticky header + full-screen backdrop) */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4 pt-safe pb-safe">
          <form
            onSubmit={handleSave}
            className="w-full max-w-md rounded-[30px] bg-[#F6F7FB] shadow-2xl max-h-[84dvh] flex flex-col overflow-hidden"
          >
            <div className="px-4 pt-4 pb-3 flex items-center justify-between shrink-0 bg-[#F6F7FB] border-b border-slate-200/50">
              <button type="button" onClick={() => setShowModal(false)} className="ios-circle-btn">
                <X className="w-4 h-4" />
              </button>
              <h3 className="text-[16px] font-bold text-[#111827]">Szczegóły zadania</h3>
              <div className="flex items-center gap-2">
                {editingTask && (
                  <button
                    type="button"
                    onClick={() => handleDelete(editingTask.id)}
                    className="ios-circle-btn !text-rose-500"
                    aria-label="Usuń"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="submit"
                  disabled={saving}
                  className="w-9 h-9 rounded-full bg-[#3B6EF6] text-white flex items-center justify-center shadow-md cursor-pointer"
                  aria-label="Zapisz"
                >
                  <Check className="w-4 h-4 stroke-[2.5]" />
                </button>
              </div>
            </div>

            <div className="p-4 space-y-3.5 overflow-y-auto flex-1">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Nazwa zadania..."
              required
              className="w-full px-4 py-3.5 rounded-[18px] bg-white border border-[#DCE8FD] text-[16px] font-semibold text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#3B6EF6]/30"
            />

            {/* Date Card */}
            <div className="ios-card rounded-[20px] p-3.5 space-y-2.5">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-[#EBF2FF] text-[#3B6EF6] flex items-center justify-center">
                  <CalendarIcon className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#111827]">Data</p>
                  <p className="text-[11px] text-[#6B7280]">Wybierz dzień dla zadania</p>
                </div>
              </div>
              <div className="flex items-center justify-between bg-[#F6F7FB] rounded-xl px-3 py-2">
                <span className="text-xs font-medium text-[#6B7280]">Termin</span>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="text-xs font-semibold text-[#111827] bg-white px-2.5 py-1 rounded-lg border border-slate-200/80"
                />
              </div>
            </div>

            {/* Highlight + Visibility Card */}
            <div className="ios-card rounded-[20px] p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-[#EBF2FF] text-[#3B6EF6] flex items-center justify-center">
                    <Star className="w-4 h-4" />
                  </div>
                  <span className="text-sm font-semibold text-[#111827]">Wyróżnij (Highlight)</span>
                </div>
                <button
                  type="button"
                  onClick={() => setHighlighted((h) => !h)}
                  className={`w-12 h-7 rounded-full transition-colors p-0.5 cursor-pointer ${
                    highlighted ? 'bg-[#3B6EF6]' : 'bg-[#E5E7EB]'
                  }`}
                >
                  <div
                    className={`w-6 h-6 rounded-full bg-white shadow transition-transform ${
                      highlighted ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="h-px bg-slate-100" />

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setVisibility('shared')}
                  className={`py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                    visibility === 'shared'
                      ? 'bg-[#DCE8FD] text-[#2554D6]'
                      : 'bg-[#F6F7FB] text-[#6B7280]'
                  }`}
                >
                  💕 Wspólne (dla dwojga)
                </button>
                <button
                  type="button"
                  onClick={() => setVisibility('private')}
                  className={`py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                    visibility === 'private'
                      ? 'bg-[#DCE8FD] text-[#2554D6]'
                      : 'bg-[#F6F7FB] text-[#6B7280]'
                  }`}
                >
                  🔒 Prywatne
                </button>
              </div>
            </div>

            {/* Subtasks & Notes */}
            <div className="ios-card rounded-[20px] p-3.5 space-y-2">
              <p className="text-xs font-semibold text-[#6B7280]">Podzadania (jedno w linii)</p>
              <textarea
                value={subtaskText}
                onChange={(e) => setSubtaskText(e.target.value)}
                rows={2}
                placeholder="Opcjonalne kroki..."
                className="w-full rounded-xl bg-[#F6F7FB] px-3 py-2 text-xs text-[#111827] focus:outline-none"
              />
              <p className="text-xs font-semibold text-[#6B7280] pt-1">Notatki</p>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                placeholder="Szczegóły, linki lub uwagi..."
                className="w-full rounded-xl bg-[#F6F7FB] px-3 py-2 text-xs text-[#111827] focus:outline-none"
              />
            </div>
            </div>
          </form>
        </div>
      )}

      {/* PLANAWAY COMPLETED HISTORY SHEET (matches IMG_4275 & IMG_4272) */}
      {showCompletedModal && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
          <div className="w-full max-w-md rounded-[30px] bg-[#F6F7FB] p-4 space-y-4 shadow-2xl max-h-[85dvh] overflow-y-auto animate-fade-up">
            <div className="flex items-center justify-between">
              <button onClick={() => setShowCompletedModal(false)} className="ios-circle-btn">
                <X className="w-4 h-4" />
              </button>
              <h3 className="text-[16px] font-bold text-[#111827]">Ukończone</h3>
              <div className="w-9" />
            </div>

            <div className="ios-card rounded-[24px] p-4 flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-full bg-[#3B6EF6] text-white flex items-center justify-center shrink-0">
                <Check className="w-6 h-6 stroke-[2.5]" />
              </div>
              <div>
                <p className="text-base font-bold text-[#111827]">
                  {pluralPl(completedHistory.length, 'ukończone zadanie', 'ukończone zadania', 'ukończonych zadań')}
                </p>
                <p className="text-xs text-[#6B7280]">Świetna robota — utrzymaj tempo!</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {([
                ['all', 'Wszystkie'],
                ['today', 'Dziś'],
                ['7d', '7 dni'],
                ['30d', '30 dni'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setCompletedRange(key)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                    completedRange === key
                      ? 'bg-[#DCE8FD] text-[#2554D6]'
                      : 'bg-white text-[#6B7280] border border-slate-200/70'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              {completedHistory.length === 0 ? (
                <p className="text-center text-xs text-[#9CA3AF] py-6">Brak ukończonych zadań w tym okresie.</p>
              ) : (
                completedHistory.map((t) => (
                  <div
                    key={t.id}
                    className="ios-card rounded-[16px] px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-5 h-5 rounded-full bg-[#DCE8FD] text-[#3B6EF6] flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#111827] truncate">{t.title}</p>
                        {t.completed_at && (
                          <p className="text-[11px] text-[#9CA3AF] inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {new Date(t.completed_at).toLocaleTimeString('pl-PL', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </p>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => handleToggle(t)}
                      className="text-[11px] font-semibold text-[#3B6EF6] shrink-0 cursor-pointer"
                    >
                      Przywróć
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
