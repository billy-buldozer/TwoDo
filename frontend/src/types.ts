export type UserRole = 'developer' | 'partner';
export type Visibility = 'private' | 'shared';
export type Priority = 'low' | 'medium' | 'high';
export type PastelColor = 'butter' | 'blush' | 'sage' | 'lavender' | 'sky' | 'peach';
export type EventCategory = 'event' | 'birthday' | 'deadline' | 'date' | 'pwr';
export type RecurrenceType = 'none' | 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'yearly';

export interface User {
  id: number;
  username: string;
  display_name: string;
  role: UserRole;
  avatar_emoji: string;
  accent_color: string;
  premium_unlocked: boolean;
  kiss_payment_status: 'none' | 'pending' | 'approved';
  kiss_count: number;
}

export interface CoupleSettings {
  couple_name: string;
  relationship_start_date: string;
  pwr_semester_start: string;
  pwr_odd_week_first: boolean;
}

export interface KissEvent {
  id: number;
  requester_id: number;
  kind: 'paywall' | 'support';
  status: 'pending' | 'approved' | 'cancelled';
  note: string | null;
  created_at: string;
  approved_at: string | null;
}

export interface MeResponse {
  user: User;
  partner: User | null;
  couple: CoupleSettings;
  online_user_ids: number[];
  pending_kiss_event: KissEvent | null;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  me: MeResponse;
}

export interface PaywallStatus {
  premium_unlocked: boolean;
  kiss_payment_status: 'none' | 'pending' | 'approved';
  kiss_count: number;
  pending_event: KissEvent | null;
  partner_name: string | null;
  history: KissEvent[];
}

export interface SubtaskItem {
  id: string;
  title: string;
  done: boolean;
}

export interface TaskItem {
  id: number;
  owner_id: number;
  assigned_to_id: number | null;
  title: string;
  notes: string | null;
  list_name: string;
  visibility: Visibility;
  due_date: string | null;
  priority: Priority;
  color: PastelColor;
  subtasks: SubtaskItem[];
  completed: boolean;
  completed_at: string | null;
  position: number;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface GroceryItem {
  id: number;
  owner_id: number;
  list_id?: number | null;
  visibility: Visibility;
  name: string;
  quantity: number;
  unit: string;
  category: string;
  notes: string | null;
  checked: boolean;
  checked_by_id: number | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface CalendarEvent {
  id: number;
  owner_id: number;
  visibility: Visibility;
  title: string;
  description: string | null;
  location: string | null;
  category: EventCategory;
  color: PastelColor;
  start_at: string;
  end_at: string;
  all_day: boolean;
  recurrence: RecurrenceType;
  recurrence_until: string | null;
  reminder_minutes: number | null;
  version: number;
  occurrence_date: string | null;
}

export interface FreeSlot {
  start_time: string;
  end_time: string;
  duration_minutes: number;
}

export type HabitKind = 'boolean' | 'counter';
export type PwrKind = 'exam' | 'colloquium' | 'lab' | 'project';

export interface HabitItem {
  id: number;
  owner_id: number;
  list_id?: number | null;
  visibility: Visibility;
  title: string;
  icon: string;
  color: PastelColor;
  kind: HabitKind;
  target_value: number;
  unit: string | null;
  frequency_days: number;
  challenge_days: number | null;
  archived: boolean;
  my_week: Record<string, number>;
  partner_week: Record<string, number>;
  my_streak: number;
  partner_streak: number;
  my_total_days: number;
  partner_total_days: number;
}

export interface DailyStatPoint {
  date: string;
  completed: number;
  total: number;
  pct: number;
}

export interface HabitStats {
  days: DailyStatPoint[];
  weekly_pct: number;
  best_streak: number;
  total_checkins: number;
  shared_challenges_count: number;
}

export interface MilestoneItem {
  id: string;
  title: string;
  done: boolean;
}

export interface ResolutionItem {
  id: number;
  owner_id: number;
  list_id?: number | null;
  visibility: Visibility;
  title: string;
  description: string | null;
  year: number;
  category: string;
  color: PastelColor;
  progress: number;
  target_value?: number | null;
  current_value?: number;
  step_value?: number;
  unit?: string | null;
  milestones: MilestoneItem[];
  completed: boolean;
  created_at: string;
}

export interface PwrItem {
  id: number;
  owner_id: number;
  visibility: Visibility;
  title: string;
  course: string;
  kind: PwrKind;
  due_at: string;
  location: string | null;
  notes: string | null;
  color: PastelColor;
  completed: boolean;
  days_left: number;
}

export interface IcsImportResult {
  imported: number;
  skipped_duplicates: number;
  sample_titles: string[];
}

export interface PwrSemester {
  name: string;
  kind: string;
  start_date: string | null;
  end_date: string | null;
  classes_start: string | null;
  classes_end: string | null;
  exam_start: string | null;
  exam_end: string | null;
  break_start: string | null;
  break_end: string | null;
}

export interface PwrDayOff {
  start_date: string;
  end_date: string;
  title: string;
  kind: 'holiday' | 'break' | 'exam';
}

export interface PwrDaySwap {
  date: string;
  target_weekday: number; // 0=Mon .. 6=Sun
  target_parity: 'TN' | 'TP';
  target_label: string;
  note: string;
}

export interface PwrMixedWeek {
  start_date: string;
  end_date: string;
  note: string;
}

export interface PwrAcademicCalendar {
  source_url: string;
  semesters: PwrSemester[];
  days_off: PwrDayOff[];
  swaps: PwrDaySwap[];
  mixed_weeks: PwrMixedWeek[];
  fetched_at: string;
}

// ─── PHASE 4 COLLECTIONS (ALL PLANAWAY LIST KINDS) ────────────────
export type BookStatus = 'to_read' | 'reading' | 'finished' | 'on_hold';
export interface BookItem {
  id: number;
  owner_id: number;
  list_id?: number | null;
  visibility: Visibility;
  title: string;
  author: string;
  genre: string;
  status: BookStatus;
  spine_color: string;
  rating: number | null;
  links: string[];
  notes: string | null;
  created_at: string;
}

export type MediaType = 'movie' | 'tv';
export type WatchStatus = 'up_next' | 'watching' | 'finished';
export interface WatchItem {
  id: number;
  owner_id: number;
  list_id?: number | null;
  visibility: Visibility;
  title: string;
  media_type: MediaType;
  genre: string;
  status: WatchStatus;
  total_seasons: number;
  watched_seasons: number[];
  rating: number | null;
  notes: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface WishlistItem {
  id: number;
  owner_id: number;
  list_id?: number | null;
  visibility: Visibility;
  title: string;
  price: number | null;
  currency: string;
  photo_url: string | null;
  link: string | null;
  wait_days: number;
  notes: string | null;
  reserved_by_me: boolean;
  reserved_by_partner_visible: boolean;
  completed: boolean;
  completed_at: string | null;
  created_at: string;
}

export interface NoteItem {
  id: number;
  owner_id: number;
  list_id?: number | null;
  visibility: Visibility;
  title: string;
  content: string;
  pinned: boolean;
  drawing_data: string | null;
  created_at: string;
  updated_at: string;
}

export interface JournalEntry {
  id: number;
  owner_id: number;
  entry_date: string;
  title: string;
  content: string;
  mood: string;
  drawing_data: string | null;
  created_at: string;
  updated_at: string;
}

export interface QuestionAnswer {
  text: string;
  author: string;
  emoji: string;
  updated_at: string;
}

export interface QuestionItem {
  id: number;
  owner_id: number;
  list_id?: number | null;
  visibility: Visibility;
  prompt: string;
  category: string;
  answers: Record<string, QuestionAnswer>;
  position: number;
  created_at: string;
}

export type GiftTheme = 'purple' | 'pink' | 'christmas' | 'blue';
export interface GiftDoorItem {
  day: number;
  title: string;
  note: string;
  photo_url: string | null;
  style: string;
  opened_at: string | null;
}

export interface GiftCalendar {
  id: number;
  owner_id: number;
  list_id?: number | null;
  visibility: Visibility;
  title: string;
  subtitle: string;
  from_name: string;
  theme: GiftTheme;
  start_date: string;
  total_days: number;
  doors: GiftDoorItem[];
  created_at: string;
}

export type ListKind =
  | 'daily_tasks'
  | 'checklist'
  | 'events'
  | 'habits'
  | 'resolutions'
  | 'notes'
  | 'journal'
  | 'questions'
  | 'gift_calendar'
  | 'groceries'
  | 'wishlist'
  | 'watchlist'
  | 'books'
  | 'pwr'
  | 'dates'
  | 'budget'
  | 'couple'
  | 'challenges';

export type ChallengeTimeframe = 'daily' | 'custom' | 'yearly';
export type ChallengeMode = 'solo' | 'for_partner' | 'couple';

export interface ChallengeItem {
  id: number;
  owner_id: number;
  assigned_to_id: number | null;
  list_id?: number | null;
  visibility: Visibility;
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
  completed: boolean;
  completed_at: string | null;
  created_at: string;
}

export type DateKind = 'date' | 'place' | 'bucket';
export type DateBudget = 'free' | '€' | '€€' | '€€€';
export type SplitMode = 'half' | 'personal' | 'full_other';

export interface DateIdea {
  id: number;
  owner_id: number;
  list_id?: number | null;
  visibility: Visibility;
  title: string;
  kind: DateKind;
  budget: DateBudget;
  location: string | null;
  notes: string | null;
  completed: boolean;
  completed_at: string | null;
  created_at: string;
}

export interface ExpenseItem {
  id: number;
  owner_id: number;
  paid_by_id: number;
  list_id?: number | null;
  visibility: Visibility;
  title: string;
  amount: number;
  currency: string;
  category: string;
  split_mode: SplitMode;
  expense_date: string;
  settled: boolean;
  notes: string | null;
  created_at: string;
}

export interface CoupleMilestone {
  id: number;
  owner_id: number;
  list_id?: number | null;
  title: string;
  emoji: string;
  milestone_date: string;
  recurring_yearly: boolean;
  notes: string | null;
  created_at: string;
}

export interface UserList {
  id: number;
  owner_id: number;
  visibility: Visibility;
  kind: ListKind;
  name: string;
  icon: string;
  color: string; // "app" or "#RRGGBB"
  settings: Record<string, unknown>;
  position: number;
  created_at: string;
}

export type AppearanceMode = 'light' | 'tinted' | 'dark';

export interface UserPreferences {
  user_id: number;
  theme_color: string;
  custom_colors: string[];
  appearance: AppearanceMode;
  home_layout: 'list' | 'grid';
  week_starts_on: 'monday' | 'sunday';
  use_24h: boolean;
  daily_summary_enabled: boolean;
  daily_summary_time: string;
  usos_ics_url?: string | null;
}

export interface WsMessage {
  type:
    | 'presence.updated'
    | 'profile.updated'
    | 'couple.updated'
    | 'kiss.requested'
    | 'kiss.approved'
    | 'kiss.cancelled'
    | 'tasks.changed'
    | 'groceries.changed'
    | 'calendar.changed'
    | 'habits.changed'
    | 'pwr.changed'
    | 'collections.changed'
    | 'lists.changed'
    | 'pong';
  payload?: Record<string, unknown>;
}

export type TabId = 'today' | 'calendar' | 'lists' | 'habits' | 'space';
export type ListSubView =
  | 'hub'
  | 'daily_tasks'
  | 'checklist'
  | 'groceries'
  | 'books'
  | 'watchlist'
  | 'wishlist'
  | 'notes'
  | 'journal'
  | 'questions'
  | 'gift_calendar';
export type SpaceSubView = 'hub' | 'pwr';
