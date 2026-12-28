import type { EventCategory, PastelColor, Priority, RecurrenceType } from '../types';

export const PASTEL_STYLES: Record<
  PastelColor,
  { bg: string; softBg: string; border: string; text: string; dot: string; label: string }
> = {
  butter: {
    bg: 'bg-[#FBF0CC]',
    softBg: 'bg-[#FFFBF0]',
    border: 'border-[#F2DF9F]',
    text: 'text-[#9A6D1B]',
    dot: 'bg-[#E2B249]',
    label: 'Maślany',
  },
  blush: {
    bg: 'bg-[#F8DCE0]',
    softBg: 'bg-[#FFF5F6]',
    border: 'border-[#F1C0C8]',
    text: 'text-[#A84252]',
    dot: 'bg-[#E27B89]',
    label: 'Różowy',
  },
  sage: {
    bg: 'bg-[#DCECE0]',
    softBg: 'bg-[#F4FAF6]',
    border: 'border-[#BBD8C2]',
    text: 'text-[#3B6D4E]',
    dot: 'bg-[#5F9A75]',
    label: 'Szałwia',
  },
  lavender: {
    bg: 'bg-[#E6DFF8]',
    softBg: 'bg-[#F7F4FE]',
    border: 'border-[#D1C4F2]',
    text: 'text-[#674FA7]',
    dot: 'bg-[#8E76CC]',
    label: 'Lawenda',
  },
  sky: {
    bg: 'bg-[#D9ECFA]',
    softBg: 'bg-[#F2F8FE]',
    border: 'border-[#B8D9F3]',
    text: 'text-[#356691]',
    dot: 'bg-[#5A96C9]',
    label: 'Błękit',
  },
  peach: {
    bg: 'bg-[#FDE4D2]',
    softBg: 'bg-[#FFF7F1]',
    border: 'border-[#F6CAA9]',
    text: 'text-[#B35F31]',
    dot: 'bg-[#E08A5A]',
    label: 'Brzoskwinia',
  },
};

export const PASTEL_COLORS: PastelColor[] = ['butter', 'blush', 'sage', 'sky', 'lavender', 'peach'];

export const PRIORITY_LABELS: Record<Priority, { label: string; badge: string }> = {
  low: { label: 'Spokojnie', badge: 'bg-[#DCECE0] text-[#3B6D4E]' },
  medium: { label: 'Normalny', badge: 'bg-[#FBF0CC] text-[#9A6D1B]' },
  high: { label: 'Pilne!', badge: 'bg-[#F8DCE0] text-[#A84252]' },
};

export const GROCERY_CATEGORIES = [
  { name: 'Warzywa i owoce', emoji: '🍓' },
  { name: 'Nabiał', emoji: '🥛' },
  { name: 'Pieczywo', emoji: '🥐' },
  { name: 'Mięso i ryby', emoji: '🍗' },
  { name: 'Spiżarnia', emoji: '🍝' },
  { name: 'Napoje', emoji: '🧃' },
  { name: 'Przekąski', emoji: '🍫' },
  { name: 'Chemia i dom', emoji: '🫧' },
  { name: 'Inne', emoji: '🧺' },
];

export const GROCERY_UNITS = ['szt.', 'kg', 'g', 'l', 'ml', 'opak.', 'pęczek'];

export const EVENT_CATEGORIES: Record<EventCategory, { label: string; emoji: string; defaultColor: PastelColor }> = {
  event: { label: 'Wydarzenie', emoji: '📅', defaultColor: 'sky' },
  date: { label: 'Randka', emoji: '💕', defaultColor: 'blush' },
  deadline: { label: 'Deadline', emoji: '⏰', defaultColor: 'peach' },
  birthday: { label: 'Urodziny / Rocznica', emoji: '🎂', defaultColor: 'lavender' },
  pwr: { label: 'Zajęcia PWr', emoji: '🎓', defaultColor: 'sage' },
};

export const RECURRENCE_LABELS: Record<RecurrenceType, string> = {
  none: 'Jednorazowo',
  daily: 'Codziennie',
  weekly: 'Co tydzień',
  biweekly: 'Co 2 tygodnie (TP/TN)',
  monthly: 'Co miesiąc',
  yearly: 'Co rok',
};

export function toLocalDateISO(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatTimeLocal(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
}

function mondayStartUTC(d: Date): number {
  const local = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0);
  const day = local.getDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  local.setDate(local.getDate() + diffToMon);
  return Date.UTC(local.getFullYear(), local.getMonth(), local.getDate());
}

export function getPwrWeekInfo(
  target: Date,
  semesterStart: string,
  oddFirst: boolean,
): { code: 'TN' | 'TP'; weekNumber: number } {
  const start = new Date(`${semesterStart}T12:00:00`);
  if (Number.isNaN(start.getTime())) return { code: 'TN', weekNumber: 1 };
  const diffWeeks = Math.round((mondayStartUTC(target) - mondayStartUTC(start)) / (7 * 86400000));
  // Week 0 (week containing semesterStart) is week 1 -> TN (odd week) when oddFirst is true
  const parityIndex = ((diffWeeks % 2) + 2) % 2;
  const isOdd = parityIndex === 0 ? oddFirst : !oddFirst;
  return {
    code: isOdd ? 'TN' : 'TP',
    weekNumber: diffWeeks + 1,
  };
}

export function getPwrWeekForDate(target: Date, semesterStart: string, oddFirst: boolean): 'TN' | 'TP' {
  return getPwrWeekInfo(target, semesterStart, oddFirst).code;
}

/** Polish grammatical pluralization: 1 -> one, 2-4 (except 12-14) -> few, 0/5+ -> many. */
export function pluralWord(count: number, one: string, few: string, many: string): string {
  const n = Math.abs(Math.trunc(count));
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (n === 1) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export function pluralPl(count: number, one: string, few: string, many: string): string {
  return `${count} ${pluralWord(count, one, few, many)}`;
}
