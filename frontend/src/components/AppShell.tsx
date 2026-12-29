import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  ListFilter,
  Pencil,
  Pin,
  Plus,
  Search,
  Settings,
  Sparkles,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  booksApi,
  calendarApi,
  challengesApi,
  datesApi,
  expensesApi,
  giftCalendarsApi,
  groceriesApi,
  habitsApi,
  journalApi,
  listsApi,
  milestonesApi,
  notesApi,
  preferencesApi,
  pwrApi,
  questionsApi,
  resolutionsApi,
  tasksApi,
  watchlistApi,
  wishlistApi,
} from '../lib/api';
import { formatTimeLocal, getPwrWeekForDate, pluralPl, toLocalDateISO } from '../lib/pastels';
import { applyGlobalTheme, getAccentCssVars, ICON_MAP, type ListTemplate } from '../lib/theme';
import type {
  BookItem,
  CalendarEvent,
  ChallengeItem,
  CoupleMilestone,
  DateIdea,
  ExpenseItem,
  GiftCalendar,
  GroceryItem,
  HabitItem,
  HabitStats,
  JournalEntry,
  KissEvent,
  MeResponse,
  NoteItem,
  PwrItem,
  QuestionItem,
  ResolutionItem,
  TaskItem,
  UserList,
  UserPreferences,
  Visibility,
  WatchItem,
  WishlistItem,
} from '../types';
import type { WsStatus } from '../hooks/useSyncSocket';
import { BooksView } from './BooksView';
import { BudgetView } from './BudgetView';
import { CalendarView } from './CalendarView';
import { ChallengesView } from './ChallengesView';
import { CoupleHubView } from './CoupleHubView';
import { DatesView } from './DatesView';
import { GiftCalendarView } from './GiftCalendarView';
import { GroceriesView } from './GroceriesView';
import { HabitsView } from './HabitsView';
import { JournalView } from './JournalView';
import { ListInfoModal } from './ListInfoModal';
import { NewListSheet } from './NewListSheet';
import { NotesView } from './NotesView';
import { ProgressRing } from './PlanawayUI';
import { PwrHubView } from './PwrHubView';
import { QuestionsView } from './QuestionsView';
import { SettingsModal } from './SettingsModal';
import { TasksView } from './TasksView';
import { WatchlistView } from './WatchlistView';
import { WishlistView } from './WishlistView';

interface AppShellProps {
  me: MeResponse;
  wsStatus: WsStatus;
  syncVersion: number;
  supportPending: KissEvent | null;
  onSupportRequested: (event: KissEvent) => void;
  onMeUpdated: (updater: (prev: MeResponse) => MeResponse) => void;
  onLogout: () => void;
}

const DEFAULT_PREFS: UserPreferences = {
  user_id: 0,
  theme_color: '#3B6EF6',
  custom_colors: [],
  appearance: 'light',
  home_layout: 'list',
  week_starts_on: 'monday',
  use_24h: true,
  daily_summary_enabled: true,
  daily_summary_time: '08:30',
};

export function AppShell({
  me,
  wsStatus,
  syncVersion,
  supportPending,
  onSupportRequested,
  onMeUpdated,
  onLogout,
}: AppShellProps) {
  const todayISO = toLocalDateISO();

  const [userLists, setUserLists] = useState<UserList[]>([]);
  const [prefs, setPrefs] = useState<UserPreferences>(DEFAULT_PREFS);
  const [activeListId, setActiveListId] = useState<number | null>(null);

  // Home controls
  const [homeQuery, setHomeQuery] = useState('');
  const [homeFilter, setHomeFilter] = useState<'all' | Visibility>('all');
  const [editHomeMode, setEditHomeMode] = useState(false);

  // Modals
  const [showSettings, setShowSettings] = useState(false);
  const [showNewListSheet, setShowNewListSheet] = useState(false);
  const [creatingTemplate, setCreatingTemplate] = useState<ListTemplate | null>(null);
  const [editingList, setEditingList] = useState<UserList | null>(null);

  // Live data across all 17 templates
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [groceries, setGroceries] = useState<GroceryItem[]>([]);
  const [todayEvents, setTodayEvents] = useState<CalendarEvent[]>([]);
  const [habits, setHabits] = useState<HabitItem[]>([]);
  const [habitStats, setHabitStats] = useState<HabitStats | null>(null);
  const [resolutions, setResolutions] = useState<ResolutionItem[]>([]);
  const [pwrItems, setPwrItems] = useState<PwrItem[]>([]);
  const [books, setBooks] = useState<BookItem[]>([]);
  const [watchlist, setWatchlist] = useState<WatchItem[]>([]);
  const [wishlist, setWishlist] = useState<WishlistItem[]>([]);
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [giftCalendars, setGiftCalendars] = useState<GiftCalendar[]>([]);
  const [dateIdeas, setDateIdeas] = useState<DateIdea[]>([]);
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [milestones, setMilestones] = useState<CoupleMilestone[]>([]);
  const [challenges, setChallenges] = useState<ChallengeItem[]>([]);

  const refreshData = useCallback(async () => {
    try {
      const [ul, pr, t, g, e, h, st, r, p, b, w, wl, nt, jr, q, gc, dt, ex, ms, ch] = await Promise.all([
        listsApi.list(),
        preferencesApi.get(),
        tasksApi.list(),
        groceriesApi.list(),
        calendarApi.list(todayISO, todayISO),
        habitsApi.list(todayISO),
        habitsApi.stats(todayISO),
        resolutionsApi.list(),
        pwrApi.listItems(),
        booksApi.list(),
        watchlistApi.list(),
        wishlistApi.list(),
        notesApi.list(),
        journalApi.list(),
        questionsApi.list(),
        giftCalendarsApi.list(),
        datesApi.list(),
        expensesApi.list(),
        milestonesApi.list(),
        challengesApi.list(),
      ]);
      setUserLists(ul);
      setPrefs(pr);
      applyGlobalTheme(pr.theme_color, pr.appearance);
      setTasks(t);
      setGroceries(g);
      setTodayEvents(e);
      setHabits(h);
      setHabitStats(st);
      setResolutions(r);
      setPwrItems(p);
      setBooks(b);
      setWatchlist(w);
      setWishlist(wl);
      setNotes(nt);
      setJournalEntries(jr);
      setQuestions(q);
      setGiftCalendars(gc);
      setDateIdeas(dt);
      setExpenses(ex);
      setMilestones(ms);
      setChallenges(ch);
    } catch {
      // keep current UI state on transient failure
    }
  }, [todayISO]);

  useEffect(() => {
    refreshData();
  }, [refreshData, syncVersion]);

  const partnerOnline = useMemo(
    () => Boolean(me.partner && me.online_user_ids.includes(me.partner.id)),
    [me.online_user_ids, me.partner],
  );
  const pwrWeek = useMemo(
    () => getPwrWeekForDate(new Date(), me.couple.pwr_semester_start, me.couple.pwr_odd_week_first),
    [me.couple.pwr_semester_start, me.couple.pwr_odd_week_first],
  );
  const daysTogether = useMemo(() => {
    const start = new Date(me.couple.relationship_start_date);
    if (Number.isNaN(start.getTime())) return 0;
    return Math.max(0, Math.floor((Date.now() - start.getTime()) / 86400000));
  }, [me.couple.relationship_start_date]);

  const activeList = useMemo(
    () => userLists.find((l) => l.id === activeListId) ?? null,
    [userLists, activeListId],
  );

  const isFirstOfKind = useCallback(
    (list: UserList) => userLists.find((l) => l.kind === list.kind)?.id === list.id,
    [userLists],
  );

  const scopeByList = useCallback(
    <T extends { list_id?: number | null }>(items: T[], list: UserList): T[] => {
      const first = isFirstOfKind(list);
      return items.filter((i) => i.list_id === list.id || (first && (i.list_id === null || i.list_id === undefined)));
    },
    [isFirstOfKind],
  );

  const getTasksForList = useCallback(
    (list: UserList): TaskItem[] => {
      const first = isFirstOfKind(list);
      const listKey = `list:${list.id}`;
      if (list.kind === 'daily_tasks') {
        return tasks.filter(
          (t) =>
            (t.list_name === listKey || (first && t.list_name !== 'Checklista' && !t.list_name.startsWith('list:'))) &&
            (!t.due_date || t.due_date === todayISO),
        );
      }
      return tasks.filter((t) => t.list_name === listKey || (first && t.list_name === 'Checklista'));
    },
    [isFirstOfKind, tasks, todayISO],
  );

  const getListSummary = useCallback(
    (list: UserList): { subtitle: string; pct: number } => {
      switch (list.kind) {
        case 'daily_tasks':
        case 'checklist': {
          const listTasks = getTasksForList(list);
          const done = listTasks.filter((t) => t.completed).length;
          return {
            subtitle: listTasks.length
              ? list.kind === 'daily_tasks'
                ? `${done} z ${listTasks.length} zrobione dziś`
                : `${done} z ${listTasks.length} odhaczonych`
              : list.kind === 'daily_tasks'
                ? 'Brak zadań na dziś'
                : 'Pusta checklista',
            pct: listTasks.length ? Math.round((done / listTasks.length) * 100) : 0,
          };
        }
        case 'events':
          return {
            subtitle: `${pluralPl(todayEvents.length, 'wydarzenie', 'wydarzenia', 'wydarzeń')} dziś`,
            pct: todayEvents.length > 0 ? 100 : 0,
          };
        case 'habits': {
          const scoped = scopeByList(habits, list);
          const done = scoped.filter((h) => (h.my_week[todayISO] ?? 0) >= h.target_value).length;
          return {
            subtitle: scoped.length ? `${done} z ${scoped.length} ukończonych dziś` : 'Dodaj pierwszy nawyk',
            pct: scoped.length ? Math.round((done / scoped.length) * 100) : 0,
          };
        }
        case 'resolutions': {
          const scoped = scopeByList(resolutions, list);
          const achieved = scoped.filter((r) => r.completed).length;
          const avg = scoped.length
            ? Math.round(scoped.reduce((acc, r) => acc + r.progress, 0) / scoped.length)
            : 0;
          return {
            subtitle: scoped.length
              ? `${pluralPl(achieved, 'osiągnięty', 'osiągnięte', 'osiągniętych')} • ${pluralPl(scoped.length, 'cel', 'cele', 'celów')}`
              : 'Dodaj postanowienia',
            pct: avg,
          };
        }
        case 'groceries': {
          const scoped = scopeByList(groceries, list);
          const checked = scoped.filter((g) => g.checked).length;
          const left = scoped.length - checked;
          return {
            subtitle: scoped.length
              ? `${pluralPl(left, 'produkt', 'produkty', 'produktów')} do kupienia`
              : 'Koszyk jest pusty',
            pct: scoped.length ? Math.round((checked / scoped.length) * 100) : 0,
          };
        }
        case 'books': {
          const scoped = scopeByList(books, list);
          const finished = scoped.filter((b) => b.status === 'finished').length;
          return {
            subtitle: scoped.length
              ? `${pluralPl(scoped.length, 'książka', 'książki', 'książek')} • ${pluralPl(finished, 'przeczytana', 'przeczytane', 'przeczytanych')}`
              : 'Pusta biblioteczka',
            pct: scoped.length ? Math.round((finished / scoped.length) * 100) : 0,
          };
        }
        case 'watchlist': {
          const scoped = scopeByList(watchlist, list);
          const finished = scoped.filter((w) => w.status === 'finished').length;
          const left = scoped.length - finished;
          return {
            subtitle: scoped.length
              ? `${pluralPl(left, 'tytuł', 'tytuły', 'tytułów')} do obejrzenia`
              : 'Brak filmów i seriali',
            pct: scoped.length ? Math.round((finished / scoped.length) * 100) : 0,
          };
        }
        case 'wishlist': {
          const scoped = scopeByList(wishlist, list);
          const done = scoped.filter((w) => w.completed).length;
          return {
            subtitle: scoped.length
              ? pluralPl(scoped.length - done, 'życzenie', 'życzenia', 'życzeń')
              : 'Dodaj wymarzone rzeczy',
            pct: scoped.length ? Math.round((done / scoped.length) * 100) : 0,
          };
        }
        case 'gift_calendar': {
          const scoped = scopeByList(giftCalendars, list);
          const totalDoors = scoped.reduce((a, c) => a + c.doors.length, 0);
          const opened = scoped.reduce((a, c) => a + c.doors.filter((d) => d.opened_at).length, 0);
          return {
            subtitle: totalDoors ? `${opened} z ${totalDoors} okienek otwartych` : 'Stwórz kalendarz',
            pct: totalDoors ? Math.round((opened / totalDoors) * 100) : 0,
          };
        }
        case 'notes': {
          const scoped = scopeByList(notes, list);
          return {
            subtitle: pluralPl(scoped.length, 'notatka', 'notatki', 'notatek'),
            pct: scoped.length > 0 ? 100 : 0,
          };
        }
        case 'journal':
          return {
            subtitle: pluralPl(journalEntries.length, 'zapisany dzień', 'zapisane dni', 'zapisanych dni'),
            pct: journalEntries.some((j) => j.entry_date === todayISO) ? 100 : 0,
          };
        case 'questions': {
          const scoped = scopeByList(questions, list);
          const answered = scoped.filter((q) => Boolean(q.answers[String(me.user.id)]?.text)).length;
          return {
            subtitle: `${answered} z ${scoped.length} odpowiedzianych`,
            pct: scoped.length ? Math.round((answered / scoped.length) * 100) : 0,
          };
        }
        case 'pwr': {
          const open = pwrItems.filter((p) => !p.completed).length;
          const done = pwrItems.length - open;
          return {
            subtitle: `Tydzień ${pwrWeek} • ${pluralPl(open, 'termin', 'terminy', 'terminów')}`,
            pct: pwrItems.length ? Math.round((done / pwrItems.length) * 100) : 0,
          };
        }
        case 'dates': {
          const scoped = scopeByList(dateIdeas, list);
          const done = scoped.filter((d) => d.completed).length;
          return {
            subtitle: scoped.length
              ? `${pluralPl(scoped.length - done, 'pomysł', 'pomysły', 'pomysłów')} • ${pluralPl(done, 'zrobiony', 'zrobione', 'zrobionych')}`
              : 'Dodaj pomysły na randki',
            pct: scoped.length ? Math.round((done / scoped.length) * 100) : 0,
          };
        }
        case 'budget': {
          const scoped = scopeByList(expenses, list);
          const monthTotal = scoped
            .filter((e) => e.expense_date.startsWith(todayISO.slice(0, 7)))
            .reduce((acc, e) => acc + e.amount, 0);
          return {
            subtitle: `${monthTotal.toFixed(0)} zł w tym miesiącu`,
            pct: monthTotal > 0 ? 100 : 0,
          };
        }
        case 'couple':
          return {
            subtitle: `${pluralPl(daysTogether, 'dzień', 'dni', 'dni')} razem 💕 • ${pluralPl(milestones.length, 'ważna data', 'ważne daty', 'ważnych dat')}`,
            pct: 100,
          };
        case 'challenges': {
          const scoped = scopeByList(challenges, list);
          const done = scoped.filter((c) => c.completed).length;
          const active = scoped.length - done;
          return {
            subtitle: scoped.length
              ? `${pluralPl(active, 'aktywne wyzwanie', 'aktywne wyzwania', 'aktywnych wyzwań')} • ${done} zaliczonych`
              : 'Wyznacz pierwsze wyzwanie',
            pct: scoped.length ? Math.round((done / scoped.length) * 100) : 0,
          };
        }
      }
    },
    [
      getTasksForList,
      scopeByList,
      todayEvents,
      habits,
      todayISO,
      resolutions,
      groceries,
      books,
      watchlist,
      wishlist,
      giftCalendars,
      notes,
      journalEntries,
      questions,
      me.user.id,
      pwrItems,
      pwrWeek,
      dateIdeas,
      expenses,
      daysTogether,
      milestones.length,
      challenges,
    ],
  );

  const visibleHomeLists = useMemo(() => {
    return userLists.filter((l) => {
      if (homeFilter !== 'all' && l.visibility !== homeFilter) return false;
      if (homeQuery.trim() && !l.name.toLowerCase().includes(homeQuery.trim().toLowerCase())) return false;
      return true;
    });
  }, [userLists, homeFilter, homeQuery]);

  const pinnedWidgets = useMemo(
    () => visibleHomeLists.filter((l) => Boolean(l.settings?.pinned_widget)),
    [visibleHomeLists],
  );

  const togglePinWidget = async (list: UserList) => {
    const nextPinned = !Boolean(list.settings?.pinned_widget);
    await listsApi.update(list.id, {
      settings: { ...(list.settings ?? {}), pinned_widget: nextPinned },
    });
    refreshData();
  };

  const moveList = async (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= userLists.length) return;
    const copy = userLists.slice();
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    setUserLists(copy);
    await listsApi.reorder(copy.map((l) => l.id));
    refreshData();
  };

  const cycleHomeFilter = () => {
    setHomeFilter((prev) => (prev === 'all' ? 'shared' : prev === 'shared' ? 'private' : 'all'));
  };

  // ─── LIVE INTERACTIVE HOME WIDGET RENDERER ──────────────────────
  const renderPinnedWidget = (list: UserList) => {
    const Icon = ICON_MAP[list.icon] ?? ICON_MAP.check;
    const resolvedHex = list.color === 'app' ? prefs.theme_color : list.color;
    const widgetVars = getAccentCssVars(resolvedHex);
    const summary = getListSummary(list);

    return (
      <section
        key={`widget-${list.id}`}
        style={widgetVars as React.CSSProperties}
        className="ios-card rounded-[28px] p-4 space-y-3 border border-[#DCE8FD]/70"
      >
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={() => setActiveListId(list.id)}
            className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
          >
            <div className="w-9 h-9 rounded-full bg-[#DCE8FD] text-[#3B6EF6] flex items-center justify-center shrink-0">
              <Icon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#111827] truncate">{list.name}</p>
              <p className="text-[11px] text-[#6B7280] truncate">{summary.subtitle}</p>
            </div>
          </button>
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => togglePinWidget(list)}
              title="Odepnij widżet"
              className="w-7 h-7 rounded-full bg-[#F4F6FA] text-[#3B6EF6] flex items-center justify-center cursor-pointer"
            >
              <Pin className="w-3.5 h-3.5 fill-current" />
            </button>
            <button
              onClick={() => setActiveListId(list.id)}
              className="w-7 h-7 rounded-full bg-[#EBF2FF] text-[#3B6EF6] flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Live Interactive Body depending on Template */}
        {(list.kind === 'daily_tasks' || list.kind === 'checklist') && (() => {
          const items = getTasksForList(list).slice(0, 4);
          return items.length === 0 ? (
            <p className="text-xs text-[#9CA3AF] px-1">Brak otwartych zadań — kliknij strzałkę, aby dodać.</p>
          ) : (
            <div className="space-y-1.5">
              {items.map((t) => (
                <button
                  key={t.id}
                  onClick={() => tasksApi.update(t.id, { completed: !t.completed }).then(refreshData)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-2xl text-left cursor-pointer ${
                    t.priority === 'high' && !t.completed ? 'bg-[#DCE8FD]' : 'bg-[#F6F7FB]'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                      t.completed ? 'bg-[#3B6EF6] border-[#3B6EF6] text-white' : 'bg-white border-[#3B6EF6]/60'
                    }`}
                  >
                    {t.completed && <Check className="w-3 h-3 stroke-[3]" />}
                  </span>
                  <span
                    className={`text-xs font-medium truncate ${
                      t.completed ? 'line-through text-[#9CA3AF]' : 'text-[#111827]'
                    }`}
                  >
                    {t.title}
                  </span>
                </button>
              ))}
            </div>
          );
        })()}

        {list.kind === 'groceries' && (() => {
          const items = scopeByList(groceries, list).filter((g) => !g.checked).slice(0, 4);
          return items.length === 0 ? (
            <p className="text-xs text-[#9CA3AF] px-1">Koszyk jest pusty ✨</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {items.map((g) => (
                <button
                  key={g.id}
                  onClick={() => groceriesApi.update(g.id, { checked: true }).then(refreshData)}
                  className="px-3 py-1.5 rounded-full bg-[#F4F6FA] hover:bg-[#DCE8FD] text-xs font-semibold text-[#111827] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="w-3.5 h-3.5 rounded-full border-2 border-[#3B6EF6]/70" />
                  <span>{g.name}</span>
                  <span className="text-[10px] text-[#6B7280]">
                    {g.quantity} {g.unit}
                  </span>
                </button>
              ))}
            </div>
          );
        })()}

        {list.kind === 'habits' && (() => {
          const items = scopeByList(habits, list);
          return items.length === 0 ? (
            <p className="text-xs text-[#9CA3AF] px-1">Dodaj pierwszy nawyk</p>
          ) : (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {items.map((h) => {
                const done = (h.my_week[todayISO] ?? 0) >= h.target_value;
                return (
                  <button
                    key={h.id}
                    onClick={() =>
                      habitsApi
                        .log(h.id, { log_date: todayISO, delta: h.kind === 'counter' ? 1 : undefined })
                        .then(refreshData)
                    }
                    className={`shrink-0 px-3 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                      done ? 'bg-[#3B6EF6] text-white' : 'bg-[#F4F6FA] text-[#374151]'
                    }`}
                  >
                    <span>{h.icon}</span>
                    <span>{h.title}</span>
                  </button>
                );
              })}
            </div>
          );
        })()}

        {list.kind === 'couple' && (
          <div className="rounded-2xl bg-[#EBF2FF] p-3.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-2xl font-extrabold text-[#111827] leading-none">
                {pluralPl(daysTogether, 'dzień', 'dni', 'dni')} razem 💕
              </p>
              <p className="text-[11px] font-medium text-[#6B7280] mt-1">
                Od {me.couple.relationship_start_date}
              </p>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-white text-center shadow-xs">
              <p className="text-sm font-extrabold text-[#E5537A]">{me.user.kiss_count} 💋</p>
              <p className="text-[9px] font-semibold text-[#6B7280]">buziaki</p>
            </div>
          </div>
        )}

        {list.kind === 'events' && (
          todayEvents.length === 0 ? (
            <p className="text-xs text-[#9CA3AF] px-1">Dziś brak zaplanowanych wydarzeń.</p>
          ) : (
            <div className="space-y-1.5">
              {todayEvents.slice(0, 3).map((ev, idx) => (
                <div key={`${ev.id}-${idx}`} className="flex items-center gap-2.5 text-xs">
                  <span className="font-bold text-[#3B6EF6] w-11">
                    {ev.all_day ? 'Dzień' : formatTimeLocal(ev.start_at)}
                  </span>
                  <span className="flex-1 bg-[#F6F7FB] rounded-xl px-3 py-1.5 font-semibold text-[#111827] truncate">
                    {ev.title}
                  </span>
                </div>
              ))}
            </div>
          )
        )}

        {list.kind === 'pwr' && (() => {
          const next = pwrItems.find((p) => !p.completed && p.days_left >= 0);
          return (
            <div className="rounded-2xl bg-[#F6F7FB] px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#111827] truncate">
                {next ? `${next.title} (${next.course})` : `Tydzień ${pwrWeek} • Brak deadlinów`}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-[#DCE8FD] text-[#2554D6] text-[11px] font-bold shrink-0">
                {next ? (next.days_left === 0 ? 'DZIŚ!' : `Za ${next.days_left}d`) : pwrWeek}
              </span>
            </div>
          );
        })()}

        {list.kind === 'budget' && (() => {
          const scoped = scopeByList(expenses, list);
          let net = 0;
          for (const it of scoped) {
            if (it.settled || it.split_mode === 'personal') continue;
            const share = it.split_mode === 'half' ? it.amount / 2 : it.amount;
            if (it.paid_by_id === me.user.id) net += share;
            else net -= share;
          }
          return (
            <div className="rounded-2xl bg-[#F6F7FB] px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold">
              <span className="text-[#6B7280]">Rozliczenie pary:</span>
              <span className="text-[#3B6EF6] font-bold">
                {Math.abs(net) < 0.01
                  ? 'Na zero ✨'
                  : net > 0
                    ? `+${net.toFixed(0)} zł dla Ciebie`
                    : `${net.toFixed(0)} zł do oddania`}
              </span>
            </div>
          );
        })()}

        {list.kind === 'challenges' && (() => {
          const open = scopeByList(challenges, list).filter((c) => !c.completed).slice(0, 4);
          if (open.length === 0) {
            return <p className="text-xs text-[#9CA3AF] px-1">Brak aktywnych wyzwań — otwórz listę, aby dodać.</p>;
          }
          return (
            <div className="space-y-1.5">
              {open.map((ch) => (
                <div
                  key={ch.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[#F6F7FB]"
                >
                  <button
                    onClick={async () => {
                      await challengesApi.update(ch.id, { completed: true });
                      refreshData();
                    }}
                    className="flex items-center gap-2.5 min-w-0 text-left flex-1 cursor-pointer"
                  >
                    <span className="w-5 h-5 rounded-full border-2 border-[#3B6EF6]/60 bg-white shrink-0" />
                    <span className="text-sm font-medium text-[#111827] truncate">
                      {ch.emoji} {ch.title}
                    </span>
                  </button>
                  {ch.target_value !== null ? (
                    <button
                      onClick={async () => {
                        await challengesApi.update(ch.id, {
                          current_value: Number((ch.current_value + ch.step_value).toFixed(2)),
                        });
                        refreshData();
                      }}
                      className="px-2.5 py-1 rounded-full bg-[#DCE8FD] text-[#2554D6] text-[11px] font-bold shrink-0 cursor-pointer"
                    >
                      {ch.current_value}/{ch.target_value} {ch.unit || ''} +
                    </button>
                  ) : (
                    ch.due_date === todayISO && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[10px] font-bold shrink-0">
                        ⚡ Dziś
                      </span>
                    )
                  )}
                </div>
              ))}
            </div>
          );
        })()}

        {!['daily_tasks', 'checklist', 'groceries', 'habits', 'couple', 'events', 'pwr', 'budget', 'challenges'].includes(list.kind) && (
          <div className="flex items-center gap-3 pt-0.5">
            <ProgressRing value={summary.pct} size={42} strokeWidth={4}>
              <span className="text-[10px] font-bold text-[#3B6EF6]">{summary.pct}%</span>
            </ProgressRing>
            <div className="flex-1 h-2 rounded-full bg-[#E8ECF4] overflow-hidden">
              <div className="h-full rounded-full bg-[#3B6EF6]" style={{ width: `${summary.pct}%` }} />
            </div>
          </div>
        )}
      </section>
    );
  };

  // Render opened custom list view
  const renderActiveListView = (list: UserList) => {
    const resolvedHex = list.color === 'app' ? prefs.theme_color : list.color;
    const accentVars = getAccentCssVars(resolvedHex);
    const goHome = () => setActiveListId(null);
    const openEdit = () => setEditingList(list);
    const first = isFirstOfKind(list);

    let content: React.ReactNode = null;
    switch (list.kind) {
      case 'daily_tasks':
      case 'checklist':
        content = (
          <TasksView
            mode={list.kind === 'daily_tasks' ? 'daily' : 'checklist'}
            listId={list.id}
            listTitle={list.name}
            isFirstOfKind={first}
            carryOverUnfinished={Boolean(list.settings?.carry_over_unfinished ?? true)}
            weekStartsOn={prefs.week_starts_on}
            tasks={tasks}
            user={me.user}
            partner={me.partner}
            onRefresh={refreshData}
            onBack={goHome}
            onEditList={openEdit}
          />
        );
        break;
      case 'events':
        content = (
          <CalendarView
            listTitle={list.name}
            weekStartsOn={prefs.week_starts_on}
            use24h={prefs.use_24h}
            couple={me.couple}
            syncVersion={syncVersion}
            onChanged={refreshData}
            onBack={goHome}
            onEditList={openEdit}
          />
        );
        break;
      case 'habits':
      case 'resolutions':
        content = (
          <HabitsView
            viewMode={list.kind}
            listId={list.id}
            listTitle={list.name}
            listSettings={list.settings}
            onUpdateListSettings={async (nextSettings) => {
              await listsApi.update(list.id, { settings: nextSettings });
              refreshData();
            }}
            habits={scopeByList(habits, list)}
            stats={habitStats}
            resolutions={scopeByList(resolutions, list)}
            user={me.user}
            partner={me.partner}
            onRefresh={refreshData}
            onBack={goHome}
            onEditList={openEdit}
          />
        );
        break;
      case 'groceries':
        content = (
          <GroceriesView
            listId={list.id}
            listTitle={list.name}
            items={scopeByList(groceries, list)}
            user={me.user}
            partner={me.partner}
            partnerOnline={partnerOnline}
            onRefresh={refreshData}
            onBack={goHome}
            onEditList={openEdit}
          />
        );
        break;
      case 'books':
        content = (
          <BooksView
            listId={list.id}
            listTitle={list.name}
            books={scopeByList(books, list)}
            onRefresh={refreshData}
            onBack={goHome}
            onEditList={openEdit}
          />
        );
        break;
      case 'watchlist':
        content = (
          <WatchlistView
            listId={list.id}
            listTitle={list.name}
            items={scopeByList(watchlist, list)}
            onRefresh={refreshData}
            onBack={goHome}
            onEditList={openEdit}
          />
        );
        break;
      case 'wishlist':
        content = (
          <WishlistView
            listId={list.id}
            listTitle={list.name}
            items={scopeByList(wishlist, list)}
            user={me.user}
            partner={me.partner}
            onRefresh={refreshData}
            onBack={goHome}
            onEditList={openEdit}
          />
        );
        break;
      case 'gift_calendar':
        content = (
          <GiftCalendarView
            listId={list.id}
            listTitle={list.name}
            calendars={scopeByList(giftCalendars, list)}
            user={me.user}
            partner={me.partner}
            onRefresh={refreshData}
            onBack={goHome}
            onEditList={openEdit}
          />
        );
        break;
      case 'notes':
        content = (
          <NotesView
            listId={list.id}
            listTitle={list.name}
            notes={scopeByList(notes, list)}
            onRefresh={refreshData}
            onBack={goHome}
            onEditList={openEdit}
          />
        );
        break;
      case 'journal':
        content = (
          <JournalView
            listTitle={list.name}
            entries={journalEntries}
            onRefresh={refreshData}
            onBack={goHome}
            onEditList={openEdit}
          />
        );
        break;
      case 'questions':
        content = (
          <QuestionsView
            listId={list.id}
            listTitle={list.name}
            questions={scopeByList(questions, list)}
            user={me.user}
            partner={me.partner}
            onRefresh={refreshData}
            onBack={goHome}
            onEditList={openEdit}
          />
        );
        break;
      case 'pwr':
        content = (
          <PwrHubView
            listTitle={list.name}
            savedUsosUrl={prefs.usos_ics_url ?? ''}
            items={pwrItems}
            couple={me.couple}
            onCoupleUpdated={(couple) => onMeUpdated((prev) => ({ ...prev, couple }))}
            onRefresh={refreshData}
            onBack={goHome}
            onEditList={openEdit}
          />
        );
        break;
      case 'dates':
        content = (
          <DatesView
            listId={list.id}
            listTitle={list.name}
            items={scopeByList(dateIdeas, list)}
            onRefresh={refreshData}
            onBack={goHome}
            onEditList={openEdit}
          />
        );
        break;
      case 'budget':
        content = (
          <BudgetView
            listId={list.id}
            listTitle={list.name}
            items={scopeByList(expenses, list)}
            user={me.user}
            partner={me.partner}
            onRefresh={refreshData}
            onBack={goHome}
            onEditList={openEdit}
          />
        );
        break;
      case 'couple':
        content = (
          <CoupleHubView
            listId={list.id}
            listTitle={list.name}
            couple={me.couple}
            user={me.user}
            partner={me.partner}
            milestones={scopeByList(milestones, list)}
            onRefresh={refreshData}
            onBack={goHome}
            onEditList={openEdit}
          />
        );
        break;
      case 'challenges':
        content = (
          <ChallengesView
            listId={list.id}
            listTitle={list.name}
            items={scopeByList(challenges, list)}
            user={me.user}
            partner={me.partner}
            onRefresh={refreshData}
            onBack={goHome}
            onEditList={openEdit}
          />
        );
        break;
    }

    return (
      <div style={accentVars as React.CSSProperties} className="min-h-dvh planaway-bg pb-24 pt-safe">
        <div className="max-w-lg mx-auto px-4 pt-2">{content}</div>
      </div>
    );
  };

  return (
    <>
      {activeList ? (
        renderActiveListView(activeList)
      ) : (
        <div className="min-h-dvh planaway-bg pb-28 pt-safe">
          <div className="max-w-lg mx-auto px-4 pt-2 space-y-5">
            {/* Top Bar */}
            <header className="flex items-center justify-between gap-2">
              <button
                onClick={() => setShowSettings(true)}
                className="ios-circle-btn"
                aria-label="Ustawienia"
              >
                <Settings className="w-5 h-5" />
              </button>

              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full ios-glass text-[11px] font-semibold text-[#6B7280]">
                {wsStatus === 'connected' ? (
                  <Wifi className="w-3.5 h-3.5 text-[#3B6EF6]" />
                ) : (
                  <WifiOff className="w-3.5 h-3.5 text-amber-500" />
                )}
                <span>TwoDo</span>
                {me.partner && (
                  <span className="inline-flex items-center gap-1 pl-1 border-l border-slate-200/70">
                    <span>{me.partner.avatar_emoji}</span>
                    <span
                      className={`w-2 h-2 rounded-full ${
                        partnerOnline ? 'bg-emerald-500' : 'bg-slate-300'
                      }`}
                    />
                  </span>
                )}
              </div>

              <div className="ios-glass h-10 rounded-full px-1.5 inline-flex items-center gap-1">
                <button
                  onClick={cycleHomeFilter}
                  title={`Filtr: ${homeFilter === 'all' ? 'Wszystkie' : homeFilter === 'shared' ? 'Wspólne' : 'Prywatne'}`}
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    homeFilter !== 'all' ? 'bg-[#DCE8FD] text-[#2554D6]' : 'text-[#3B6EF6]'
                  }`}
                >
                  <ListFilter className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setEditHomeMode((v) => !v)}
                  title="Edytuj, przypinaj widżety i sortuj listy"
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    editHomeMode ? 'bg-[#3B6EF6] text-white' : 'text-[#3B6EF6]'
                  }`}
                >
                  <Pencil className="w-4 h-4" />
                </button>
              </div>
            </header>

            {homeFilter !== 'all' && (
              <div className="flex items-center justify-between px-1">
                <span className="px-3 py-1 rounded-full bg-[#DCE8FD] text-[#2554D6] text-xs font-semibold">
                  Filtr: {homeFilter === 'shared' ? '💕 Tylko wspólne' : '🔒 Tylko prywatne'}
                </span>
                <button
                  onClick={() => setHomeFilter('all')}
                  className="text-xs font-semibold text-[#6B7280] cursor-pointer"
                >
                  Pokaż wszystkie
                </button>
              </div>
            )}

            {/* PINNED LIVE HOME WIDGETS SECTION */}
            {pinnedWidgets.length > 0 && (
              <div className="space-y-3 animate-fade-up">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#8E95A5] px-1">
                  📌 Przypięte widżety
                </p>
                {pinnedWidgets.map(renderPinnedWidget)}
              </div>
            )}

            {/* EMPTY STATE OR CREATED LISTS */}
            {userLists.length === 0 ? (
              <div className="pt-16 pb-10 px-4 text-center space-y-5 animate-fade-up">
                <div
                  className="w-24 h-24 mx-auto rounded-full flex items-center justify-center"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    boxShadow: '0 12px 32px -10px var(--accent-glow)',
                  }}
                >
                  <Sparkles className="w-10 h-10 text-[#3B6EF6]" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-2xl font-bold text-[#111827] tracking-tight">
                    Zacznij od pierwszej listy
                  </h2>
                  <p className="text-sm text-[#6B7280] max-w-xs mx-auto leading-relaxed">
                    Twoja przestrzeń jest czysta. Kliknij przycisk <strong>+</strong> na dole, wybierz szablon, ikonę, kolor — a wybrane listy przypnij jako widżety!
                  </p>
                </div>
                <button
                  onClick={() => setShowNewListSheet(true)}
                  className="px-6 py-3.5 rounded-full bg-[#3B6EF6] text-white text-sm font-semibold shadow-lg shadow-[#3B6EF6]/30 hover:bg-[#2E5CE0] active:scale-[0.98] transition-all inline-flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-5 h-5 stroke-[2.5]" />
                  Utwórz pierwszą listę
                </button>
              </div>
            ) : visibleHomeLists.length === 0 ? (
              <div className="ios-card rounded-[26px] p-8 text-center space-y-1">
                <p className="text-sm font-semibold text-[#374151]">Brak pasujących list</p>
                <p className="text-xs text-[#9CA3AF]">Zmień wyszukiwanie lub filtr powyżej.</p>
              </div>
            ) : (
              <div className="space-y-2.5 animate-fade-up">
                {pinnedWidgets.length > 0 && (
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#8E95A5] px-1">
                    Wszystkie listy
                  </p>
                )}
                <div className={prefs.home_layout === 'grid' ? 'grid grid-cols-2 gap-3' : 'space-y-3'}>
                  {visibleHomeLists.map((list, idx) => {
                    const Icon = ICON_MAP[list.icon] ?? ICON_MAP.check;
                    const summary = getListSummary(list);
                    const resolvedHex = list.color === 'app' ? prefs.theme_color : list.color;
                    const cardVars = getAccentCssVars(resolvedHex);
                    const isPinned = Boolean(list.settings?.pinned_widget);

                    if (prefs.home_layout === 'grid') {
                      return (
                        <div
                          key={list.id}
                          style={cardVars as React.CSSProperties}
                          onClick={() => (editHomeMode ? setEditingList(list) : setActiveListId(list.id))}
                          className="ios-card rounded-[26px] p-4 space-y-3 hover:border-[#C5DAFC] transition-all active:scale-[0.98] cursor-pointer"
                        >
                          <div className="flex items-start justify-between">
                            <div className="w-12 h-12 rounded-full bg-[#DCE8FD] text-[#3B6EF6] flex items-center justify-center">
                              <Icon className="w-6 h-6" />
                            </div>
                            {editHomeMode ? (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  togglePinWidget(list);
                                }}
                                className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer ${
                                  isPinned ? 'bg-[#3B6EF6] text-white' : 'bg-[#EBF2FF] text-[#3B6EF6]'
                                }`}
                                title="Przypnij jako widżet"
                              >
                                <Pin className="w-3.5 h-3.5" />
                              </button>
                            ) : (
                              <span className="text-xs opacity-60">
                                {list.visibility === 'shared' ? '💕' : '🔒'}
                              </span>
                            )}
                          </div>
                          <div>
                            <p className="text-[15px] font-bold text-[#111827] truncate">{list.name}</p>
                            <p className="text-[11px] font-medium text-[#6B7280] truncate mt-0.5">
                              {summary.subtitle}
                            </p>
                          </div>
                          <div className="h-1.5 rounded-full bg-[#E5EAF4] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#3B6EF6] transition-all duration-500"
                              style={{ width: `${summary.pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={list.id}
                        style={cardVars as React.CSSProperties}
                        onClick={() => (editHomeMode ? setEditingList(list) : setActiveListId(list.id))}
                        className="ios-card rounded-[26px] px-4 py-3.5 flex items-center gap-3.5 hover:border-[#C5DAFC] transition-all active:scale-[0.99] cursor-pointer"
                      >
                        <div className="w-13 h-13 rounded-full bg-[#DCE8FD] text-[#3B6EF6] flex items-center justify-center shrink-0">
                          <Icon className="w-6 h-6" />
                        </div>

                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex items-center gap-1.5">
                            <h3 className="text-[17px] font-bold text-[#111827] truncate leading-tight">
                              {list.name}
                            </h3>
                            <span className="text-[11px] opacity-60 shrink-0">
                              {list.visibility === 'shared' ? '💕' : '🔒'}
                            </span>
                          </div>
                          <p className="text-xs font-medium text-[#6B7280] truncate">{summary.subtitle}</p>
                          <div className="h-1.5 rounded-full bg-[#E8ECF4] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#3B6EF6] transition-all duration-500"
                              style={{ width: `${summary.pct}%` }}
                            />
                          </div>
                        </div>

                        {editHomeMode ? (
                          <div
                            className="flex items-center gap-1 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              onClick={() => togglePinWidget(list)}
                              title={isPinned ? 'Odepnij widżet' : 'Przypnij jako widżet na ekranie głównym'}
                              className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer ${
                                isPinned ? 'bg-[#3B6EF6] text-white' : 'bg-[#F2F4F8] text-[#374151]'
                              }`}
                            >
                              <Pin className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => moveList(idx, -1)}
                              disabled={idx === 0}
                              className="w-7 h-7 rounded-full bg-[#F2F4F8] text-[#374151] disabled:opacity-30 flex items-center justify-center cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => moveList(idx, 1)}
                              disabled={idx === userLists.length - 1}
                              className="w-7 h-7 rounded-full bg-[#F2F4F8] text-[#374151] disabled:opacity-30 flex items-center justify-center cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setEditingList(list)}
                              className="w-7 h-7 rounded-full bg-[#DCE8FD] text-[#2554D6] flex items-center justify-center cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <ChevronRight className="w-5 h-5 text-[#CBD5E1] shrink-0" />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* BOTTOM FLOATING SEARCH + "+" FAB */}
          <div className="fixed bottom-5 inset-x-0 z-30 pointer-events-none px-4 pb-safe">
            <div className="max-w-lg mx-auto flex items-center gap-2.5">
              <div className="ios-search-pill flex-1 h-12 rounded-full px-4 flex items-center gap-2.5 pointer-events-auto">
                <Search className="w-4 h-4 text-[#8E95A5] shrink-0" />
                <input
                  value={homeQuery}
                  onChange={(e) => setHomeQuery(e.target.value)}
                  placeholder="Szukaj wśród list..."
                  className="w-full bg-transparent text-[15px] font-medium text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none"
                />
                {homeQuery && (
                  <button onClick={() => setHomeQuery('')} className="text-[#9CA3AF] cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <button
                onClick={() => setShowNewListSheet(true)}
                className="ios-fab pointer-events-auto shrink-0"
                aria-label="Nowa lista"
              >
                <Plus className="w-6 h-6 stroke-[2.5]" />
              </button>
            </div>
          </div>
        </div>
      )}

      {showNewListSheet && (
        <NewListSheet
          onPickTemplate={(tpl) => {
            setShowNewListSheet(false);
            setCreatingTemplate(tpl);
          }}
          onClose={() => setShowNewListSheet(false)}
        />
      )}

      {creatingTemplate && (
        <ListInfoModal
          mode="create"
          kind={creatingTemplate.kind}
          appThemeHex={prefs.theme_color}
          onSave={async (payload) => {
            const created = await listsApi.create({
              kind: creatingTemplate.kind,
              ...payload,
            });
            setCreatingTemplate(null);
            await refreshData();
            setActiveListId(created.id);
          }}
          onClose={() => setCreatingTemplate(null)}
        />
      )}

      {editingList && (
        <ListInfoModal
          mode="edit"
          kind={editingList.kind}
          existing={editingList}
          appThemeHex={prefs.theme_color}
          onSave={async (payload) => {
            await listsApi.update(editingList.id, payload);
            setEditingList(null);
            await refreshData();
          }}
          onDelete={async () => {
            const deletedId = editingList.id;
            await listsApi.remove(deletedId);
            setEditingList(null);
            if (activeListId === deletedId) setActiveListId(null);
            await refreshData();
          }}
          onClose={() => setEditingList(null)}
        />
      )}

      {showSettings && (
        <SettingsModal
          me={me}
          prefs={prefs}
          supportPending={supportPending}
          onPrefsChanged={setPrefs}
          onMeUpdated={onMeUpdated}
          onSupportRequested={onSupportRequested}
          onLogout={onLogout}
          onClose={() => setShowSettings(false)}
        />
      )}
    </>
  );
}
