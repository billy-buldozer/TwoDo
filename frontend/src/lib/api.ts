import type {
  BookItem,
  BookStatus,
  CalendarEvent,
  ChallengeItem,
  ChallengeMode,
  ChallengeTimeframe,
  CoupleMilestone,
  CoupleSettings,
  DateBudget,
  DateIdea,
  DateKind,
  EventCategory,
  ExpenseItem,
  FreeSlot,
  GiftCalendar,
  GiftDoorItem,
  GiftTheme,
  GroceryItem,
  HabitItem,
  HabitKind,
  HabitStats,
  IcsImportResult,
  JournalEntry,
  KissEvent,
  LoginResponse,
  MediaType,
  MeResponse,
  MilestoneItem,
  NoteItem,
  PastelColor,
  PaywallStatus,
  Priority,
  PwrAcademicCalendar,
  PwrItem,
  PwrKind,
  QuestionItem,
  RecurrenceType,
  ResolutionItem,
  SplitMode,
  SubtaskItem,
  TaskItem,
  User,
  UserList,
  UserPreferences,
  Visibility,
  ListKind,
  WatchItem,
  WatchStatus,
  WishlistItem,
} from '../types';

const TOKEN_STORAGE_KEY = 'twodo_token';

export function getStoredToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY) || localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage failures in private browsing
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  const token = getStoredToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(path, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (!res.ok) {
    let detail = `Błąd serwera (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) detail = String(body.detail);
    } catch {
      // keep default error text
    }
    throw new Error(detail);
  }

  return res.json() as Promise<T>;
}

export const authApi = {
  login: async (username: string, password: string): Promise<LoginResponse> => {
    const data = await request<LoginResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    setStoredToken(data.access_token);
    return data;
  },
  logout: async (): Promise<void> => {
    try {
      await request('/api/auth/logout', { method: 'POST' });
    } finally {
      setStoredToken(null);
    }
  },
  me: () => request<MeResponse>('/api/auth/me'),
  updateProfile: (payload: Partial<Pick<User, 'display_name' | 'avatar_emoji' | 'accent_color'>>) =>
    request<User>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  updateCouple: (payload: Partial<CoupleSettings>) =>
    request<CoupleSettings>('/api/auth/couple', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};

export const paywallApi = {
  status: () => request<PaywallStatus>('/api/paywall/status'),
  requestKiss: (kind: 'paywall' | 'support' = 'paywall', note?: string) =>
    request<KissEvent>('/api/paywall/request', {
      method: 'POST',
      body: JSON.stringify({ kind, note }),
    }),
  approveKiss: (eventId: number) =>
    request<PaywallStatus>(`/api/paywall/approve/${eventId}`, {
      method: 'POST',
    }),
  cancelKiss: (eventId: number) =>
    request<PaywallStatus>(`/api/paywall/cancel/${eventId}`, {
      method: 'POST',
    }),
  resetForTesting: () =>
    request<PaywallStatus>('/api/paywall/reset', {
      method: 'POST',
    }),
};

export interface TaskCreateInput {
  title: string;
  notes?: string | null;
  list_name?: string;
  visibility?: Visibility;
  due_date?: string | null;
  priority?: Priority;
  color?: PastelColor;
  assigned_to_id?: number | null;
  subtasks?: SubtaskItem[];
}

export const tasksApi = {
  list: (params?: { visibility?: Visibility; due_date?: string; list_name?: string }) => {
    const qs = new URLSearchParams();
    if (params?.visibility) qs.set('visibility', params.visibility);
    if (params?.due_date) qs.set('due_date', params.due_date);
    if (params?.list_name) qs.set('list_name', params.list_name);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<TaskItem[]>(`/api/tasks${suffix}`);
  },
  create: (payload: TaskCreateInput) =>
    request<TaskItem>('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  update: (id: number, payload: Partial<TaskCreateInput & { completed: boolean; position: number }>) =>
    request<TaskItem>(`/api/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  remove: (id: number) => request<{ ok: boolean }>(`/api/tasks/${id}`, { method: 'DELETE' }),
};

export interface GroceryCreateInput {
  name: string;
  quantity?: number;
  unit?: string;
  category?: string;
  visibility?: Visibility;
  notes?: string | null;
  list_id?: number | null;
}

export const groceriesApi = {
  list: (visibility?: Visibility) => {
    const suffix = visibility ? `?visibility=${visibility}` : '';
    return request<GroceryItem[]>(`/api/groceries${suffix}`);
  },
  create: (payload: GroceryCreateInput) =>
    request<GroceryItem>('/api/groceries', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  update: (id: number, payload: Partial<GroceryCreateInput & { checked: boolean }>) =>
    request<GroceryItem>(`/api/groceries/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  remove: (id: number) => request<{ ok: boolean }>(`/api/groceries/${id}`, { method: 'DELETE' }),
  clearChecked: () => request<{ deleted: number }>('/api/groceries/clear-checked', { method: 'POST' }),
};

export interface EventCreateInput {
  title: string;
  description?: string | null;
  location?: string | null;
  visibility?: Visibility;
  category?: EventCategory;
  color?: PastelColor;
  start_at: string;
  end_at: string;
  all_day?: boolean;
  recurrence?: RecurrenceType;
  recurrence_until?: string | null;
  reminder_minutes?: number | null;
}

export const calendarApi = {
  list: (start: string, end: string, visibility?: Visibility) => {
    const qs = new URLSearchParams({ start, end });
    if (visibility) qs.set('visibility', visibility);
    return request<CalendarEvent[]>(`/api/calendar/events?${qs.toString()}`);
  },
  freeSlots: (dateStr: string) => {
    const tzOffset = -new Date().getTimezoneOffset();
    return request<FreeSlot[]>(
      `/api/calendar/free-slots?date=${encodeURIComponent(dateStr)}&tz_offset_minutes=${tzOffset}`,
    );
  },
  create: (payload: EventCreateInput) =>
    request<CalendarEvent>('/api/calendar/events', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  update: (id: number, payload: Partial<EventCreateInput>) =>
    request<CalendarEvent>(`/api/calendar/events/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  remove: (id: number) =>
    request<{ ok: boolean }>(`/api/calendar/events/${id}`, { method: 'DELETE' }),
};

export interface HabitCreateInput {
  title: string;
  icon?: string;
  color?: PastelColor;
  visibility?: Visibility;
  kind?: HabitKind;
  target_value?: number;
  unit?: string | null;
  frequency_days?: number;
  challenge_days?: number | null;
  list_id?: number | null;
}

export const habitsApi = {
  list: (today: string) => request<HabitItem[]>(`/api/habits?today=${encodeURIComponent(today)}`),
  stats: (today: string) => request<HabitStats>(`/api/habits/stats?today=${encodeURIComponent(today)}`),
  create: (payload: HabitCreateInput) =>
    request<HabitItem>('/api/habits', { method: 'POST', body: JSON.stringify(payload) }),
  remove: (id: number) => request<{ ok: boolean }>(`/api/habits/${id}`, { method: 'DELETE' }),
  log: (id: number, payload: { log_date: string; value?: number; delta?: number }) =>
    request<HabitItem>(`/api/habits/${id}/log`, { method: 'POST', body: JSON.stringify(payload) }),
};

export interface ResolutionCreateInput {
  title: string;
  description?: string | null;
  year?: number;
  category?: string;
  color?: PastelColor;
  visibility?: Visibility;
  progress?: number;
  target_value?: number | null;
  current_value?: number;
  step_value?: number;
  unit?: string | null;
  list_id?: number | null;
  milestones?: MilestoneItem[];
}

export const resolutionsApi = {
  list: () => request<ResolutionItem[]>('/api/resolutions'),
  create: (payload: ResolutionCreateInput) =>
    request<ResolutionItem>('/api/resolutions', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id: number, payload: Partial<ResolutionCreateInput & { completed: boolean }>) =>
    request<ResolutionItem>(`/api/resolutions/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  remove: (id: number) => request<{ ok: boolean }>(`/api/resolutions/${id}`, { method: 'DELETE' }),
};

export interface PwrItemCreateInput {
  title: string;
  course?: string;
  kind?: PwrKind;
  due_at: string;
  location?: string | null;
  notes?: string | null;
  color?: PastelColor;
  visibility?: Visibility;
}

export const pwrApi = {
  listItems: () => request<PwrItem[]>('/api/pwr/items'),
  createItem: (payload: PwrItemCreateInput) =>
    request<PwrItem>('/api/pwr/items', { method: 'POST', body: JSON.stringify(payload) }),
  updateItem: (id: number, payload: Partial<PwrItemCreateInput & { completed: boolean }>) =>
    request<PwrItem>(`/api/pwr/items/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  removeItem: (id: number) => request<{ ok: boolean }>(`/api/pwr/items/${id}`, { method: 'DELETE' }),
  importIcs: (ics_content: string, visibility: Visibility = 'private', color: PastelColor = 'sage') =>
    request<IcsImportResult>('/api/pwr/import-ics', {
      method: 'POST',
      body: JSON.stringify({ ics_content, visibility, color }),
    }),
  importIcsUrl: (url: string, visibility: Visibility = 'private', color: PastelColor = 'sky') =>
    request<IcsImportResult>('/api/pwr/import-ics-url', {
      method: 'POST',
      body: JSON.stringify({ url, visibility, color }),
    }),
  clearImported: () => request<{ deleted: number }>('/api/pwr/imported-events', { method: 'DELETE' }),
  getAcademicCalendar: () => request<PwrAcademicCalendar | null>('/api/pwr/academic-calendar'),
  syncAcademicCalendar: (url = 'https://pwr.edu.pl/studenci/kalendarz-akademicki') =>
    request<PwrAcademicCalendar>('/api/pwr/academic-calendar/sync', {
      method: 'POST',
      body: JSON.stringify({ url }),
    }),
};

// ─── PHASE 4 COLLECTIONS API ──────────────────────────────────────
export const booksApi = {
  list: () => request<BookItem[]>('/api/books'),
  create: (payload: {
    title: string;
    author?: string;
    genre?: string;
    status?: BookStatus;
    spine_color?: string;
    rating?: number | null;
    links?: string[];
    notes?: string | null;
    visibility?: Visibility;
    list_id?: number | null;
  }) => request<BookItem>('/api/books', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id: number, payload: Partial<Omit<BookItem, 'id' | 'owner_id' | 'created_at'>>) =>
    request<BookItem>(`/api/books/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  remove: (id: number) => request<{ ok: boolean }>(`/api/books/${id}`, { method: 'DELETE' }),
};

export const watchlistApi = {
  list: () => request<WatchItem[]>('/api/watchlist'),
  create: (payload: {
    title: string;
    media_type?: MediaType;
    genre?: string;
    status?: WatchStatus;
    total_seasons?: number;
    watched_seasons?: number[];
    rating?: number | null;
    notes?: string | null;
    visibility?: Visibility;
    list_id?: number | null;
  }) => request<WatchItem>('/api/watchlist', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id: number, payload: Partial<Omit<WatchItem, 'id' | 'owner_id' | 'created_at' | 'completed_at'>>) =>
    request<WatchItem>(`/api/watchlist/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  remove: (id: number) => request<{ ok: boolean }>(`/api/watchlist/${id}`, { method: 'DELETE' }),
};

export const wishlistApi = {
  list: () => request<WishlistItem[]>('/api/wishlist'),
  create: (payload: {
    title: string;
    price?: number | null;
    currency?: string;
    photo_url?: string | null;
    link?: string | null;
    wait_days?: number;
    notes?: string | null;
    visibility?: Visibility;
    list_id?: number | null;
  }) => request<WishlistItem>('/api/wishlist', { method: 'POST', body: JSON.stringify(payload) }),
  update: (
    id: number,
    payload: Partial<{
      title: string;
      price: number | null;
      currency: string;
      photo_url: string | null;
      link: string | null;
      wait_days: number;
      notes: string | null;
      visibility: Visibility;
      completed: boolean;
    }>,
  ) => request<WishlistItem>(`/api/wishlist/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  toggleReserve: (id: number) =>
    request<WishlistItem>(`/api/wishlist/${id}/toggle-reserve`, { method: 'POST' }),
  remove: (id: number) => request<{ ok: boolean }>(`/api/wishlist/${id}`, { method: 'DELETE' }),
};

export const notesApi = {
  list: () => request<NoteItem[]>('/api/notes'),
  create: (payload: {
    title: string;
    content?: string;
    pinned?: boolean;
    drawing_data?: string | null;
    visibility?: Visibility;
    list_id?: number | null;
  }) => request<NoteItem>('/api/notes', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id: number, payload: Partial<Omit<NoteItem, 'id' | 'owner_id' | 'created_at' | 'updated_at'>>) =>
    request<NoteItem>(`/api/notes/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  remove: (id: number) => request<{ ok: boolean }>(`/api/notes/${id}`, { method: 'DELETE' }),
};

export const journalApi = {
  list: () => request<JournalEntry[]>('/api/journal'),
  upsert: (payload: {
    entry_date: string;
    title: string;
    content: string;
    mood: string;
    drawing_data?: string | null;
  }) => request<JournalEntry>('/api/journal', { method: 'PUT', body: JSON.stringify(payload) }),
  remove: (id: number) => request<{ ok: boolean }>(`/api/journal/${id}`, { method: 'DELETE' }),
};

export const questionsApi = {
  list: () => request<QuestionItem[]>('/api/questions'),
  create: (payload: { prompt: string; category?: string; visibility?: Visibility; list_id?: number | null }) =>
    request<QuestionItem>('/api/questions', { method: 'POST', body: JSON.stringify(payload) }),
  answer: (id: number, text: string) =>
    request<QuestionItem>(`/api/questions/${id}/answer`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),
  remove: (id: number) => request<{ ok: boolean }>(`/api/questions/${id}`, { method: 'DELETE' }),
};

export const giftCalendarsApi = {
  list: () => request<GiftCalendar[]>('/api/gift-calendars'),
  create: (payload: {
    title: string;
    subtitle?: string;
    from_name?: string;
    theme?: GiftTheme;
    start_date: string;
    total_days?: number;
    doors?: GiftDoorItem[];
    visibility?: Visibility;
    list_id?: number | null;
  }) => request<GiftCalendar>('/api/gift-calendars', { method: 'POST', body: JSON.stringify(payload) }),
  update: (
    id: number,
    payload: Partial<{
      title: string;
      subtitle: string;
      from_name: string;
      theme: GiftTheme;
      start_date: string;
      doors: GiftDoorItem[];
    }>,
  ) => request<GiftCalendar>(`/api/gift-calendars/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  remove: (id: number) => request<{ ok: boolean }>(`/api/gift-calendars/${id}`, { method: 'DELETE' }),
};

export const listsApi = {
  list: () => request<UserList[]>('/api/lists'),
  create: (payload: {
    kind: ListKind;
    name: string;
    icon?: string;
    color?: string;
    visibility?: Visibility;
    settings?: Record<string, unknown>;
  }) => request<UserList>('/api/lists', { method: 'POST', body: JSON.stringify(payload) }),
  update: (
    id: number,
    payload: Partial<{
      name: string;
      icon: string;
      color: string;
      visibility: Visibility;
      settings: Record<string, unknown>;
      position: number;
    }>,
  ) => request<UserList>(`/api/lists/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  reorder: (ordered_ids: number[]) =>
    request<{ ok: boolean }>('/api/lists/reorder', {
      method: 'POST',
      body: JSON.stringify({ ordered_ids }),
    }),
  remove: (id: number) => request<{ ok: boolean }>(`/api/lists/${id}`, { method: 'DELETE' }),
};

export const preferencesApi = {
  get: () => request<UserPreferences>('/api/preferences'),
  update: (payload: Partial<Omit<UserPreferences, 'user_id'>>) =>
    request<UserPreferences>('/api/preferences', { method: 'PATCH', body: JSON.stringify(payload) }),
};

export const datesApi = {
  list: () => request<DateIdea[]>('/api/dates'),
  create: (payload: {
    title: string;
    kind?: DateKind;
    budget?: DateBudget;
    location?: string | null;
    notes?: string | null;
    visibility?: Visibility;
    list_id?: number | null;
  }) => request<DateIdea>('/api/dates', { method: 'POST', body: JSON.stringify(payload) }),
  update: (
    id: number,
    payload: Partial<{
      title: string;
      kind: DateKind;
      budget: DateBudget;
      location: string | null;
      notes: string | null;
      completed: boolean;
    }>,
  ) => request<DateIdea>(`/api/dates/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  remove: (id: number) => request<{ ok: boolean }>(`/api/dates/${id}`, { method: 'DELETE' }),
};

export const expensesApi = {
  list: () => request<ExpenseItem[]>('/api/expenses'),
  create: (payload: {
    title: string;
    amount: number;
    currency?: string;
    category?: string;
    split_mode?: SplitMode;
    expense_date: string;
    paid_by_id?: number | null;
    notes?: string | null;
    visibility?: Visibility;
    list_id?: number | null;
  }) => request<ExpenseItem>('/api/expenses', { method: 'POST', body: JSON.stringify(payload) }),
  update: (
    id: number,
    payload: Partial<{
      title: string;
      amount: number;
      category: string;
      split_mode: SplitMode;
      expense_date: string;
      settled: boolean;
      notes: string | null;
    }>,
  ) => request<ExpenseItem>(`/api/expenses/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  settleAll: (listId?: number) =>
    request<{ settled: number }>(
      `/api/expenses/settle-all${listId ? `?list_id=${listId}` : ''}`,
      { method: 'POST' },
    ),
  remove: (id: number) => request<{ ok: boolean }>(`/api/expenses/${id}`, { method: 'DELETE' }),
};

export const milestonesApi = {
  list: () => request<CoupleMilestone[]>('/api/milestones'),
  create: (payload: {
    title: string;
    emoji?: string;
    milestone_date: string;
    recurring_yearly?: boolean;
    notes?: string | null;
    list_id?: number | null;
  }) => request<CoupleMilestone>('/api/milestones', { method: 'POST', body: JSON.stringify(payload) }),
  remove: (id: number) => request<{ ok: boolean }>(`/api/milestones/${id}`, { method: 'DELETE' }),
};

export const pushApi = {
  getVapidKey: () => request<{ public_key: string }>('/api/push/vapid-public-key'),
  status: () => request<{ subscribed_devices: number }>('/api/push/status'),
  subscribe: (payload: { endpoint: string; p256dh: string; auth: string; user_agent?: string }) =>
    request<{ ok: boolean }>('/api/push/subscribe', { method: 'POST', body: JSON.stringify(payload) }),
  test: () => request<{ sent: number; total?: number; errors?: string[] }>('/api/push/test', { method: 'POST' }),
};

export const challengesApi = {
  list: () => request<ChallengeItem[]>('/api/challenges'),
  create: (payload: {
    title: string;
    emoji?: string;
    timeframe?: ChallengeTimeframe;
    mode?: ChallengeMode;
    due_date?: string | null;
    target_value?: number | null;
    current_value?: number;
    step_value?: number;
    unit?: string | null;
    reward?: string | null;
    notes?: string | null;
    visibility?: Visibility;
    list_id?: number | null;
  }) => request<ChallengeItem>('/api/challenges', { method: 'POST', body: JSON.stringify(payload) }),
  update: (
    id: number,
    payload: Partial<{
      title: string;
      emoji: string;
      timeframe: ChallengeTimeframe;
      mode: ChallengeMode;
      due_date: string | null;
      target_value: number | null;
      current_value: number;
      step_value: number;
      unit: string | null;
      reward: string | null;
      notes: string | null;
      visibility: Visibility;
      completed: boolean;
    }>,
  ) => request<ChallengeItem>(`/api/challenges/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  remove: (id: number) => request<{ ok: boolean }>(`/api/challenges/${id}`, { method: 'DELETE' }),
};
