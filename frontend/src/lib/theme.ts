import {
  BookOpen,
  Briefcase,
  Calendar,
  Camera,
  CheckCircle2,
  Clapperboard,
  Coffee,
  Compass,
  Dumbbell,
  FileText,
  Flame,
  Gift,
  GraduationCap,
  Heart,
  HelpCircle,
  Home,
  ListTodo,
  Music,
  NotebookPen,
  Palette,
  Plane,
  ShoppingCart,
  Sparkles,
  Star,
  Sun,
  Target,
  Trophy,
  Utensils,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { AppearanceMode, ListKind } from '../types';

export interface ThemePreset {
  id: string;
  name: string;
  hex: string;
}

export const THEME_PRESETS: ThemePreset[] = [
  { id: 'cobalt', name: 'Planaway Blue', hex: '#3B6EF6' },
  { id: 'rose', name: 'Różany', hex: '#E5537A' },
  { id: 'lavender', name: 'Lawendowy', hex: '#7C5CFA' },
  { id: 'emerald', name: 'Szałwia', hex: '#16A36B' },
  { id: 'coral', name: 'Koralowy', hex: '#F06449' },
  { id: 'teal', name: 'Morski', hex: '#0D9488' },
  { id: 'amber', name: 'Miodowy', hex: '#D97706' },
  { id: 'plum', name: 'Śliwkowy', hex: '#A855F7' },
  { id: 'sky', name: 'Błękitny', hex: '#0284C7' },
  { id: 'ink', name: 'Grafitowy', hex: '#334155' },
];

function parseHex(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 59, g: 110, b: 246 };
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function darkenHex(hex: string, factor = 0.82): string {
  const { r, g, b } = parseHex(hex);
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r * factor)}${toHex(g * factor)}${toHex(b * factor)}`;
}

export function getAccentCssVars(hex: string): Record<string, string> {
  const { r, g, b } = parseHex(hex);
  return {
    '--accent': hex,
    '--accent-hover': darkenHex(hex, 0.86),
    '--accent-deep': darkenHex(hex, 0.74),
    '--accent-soft': `rgba(${r}, ${g}, ${b}, 0.11)`,
    '--accent-highlight': `rgba(${r}, ${g}, ${b}, 0.18)`,
    '--accent-border': `rgba(${r}, ${g}, ${b}, 0.28)`,
    '--accent-glow': `rgba(${r}, ${g}, ${b}, 0.44)`,
    '--accent-rgb': `${r}, ${g}, ${b}`,
  };
}

export function applyGlobalTheme(hex: string, appearance: AppearanceMode): void {
  const root = document.documentElement;
  const vars = getAccentCssVars(hex || '#3B6EF6');
  for (const [k, v] of Object.entries(vars)) {
    root.style.setProperty(k, v);
  }
  root.setAttribute('data-appearance', appearance || 'light');

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', appearance === 'dark' ? '#0F131C' : '#F6F7FB');
  }
}

export const ICON_MAP: Record<string, LucideIcon> = {
  check: CheckCircle2,
  list: ListTodo,
  calendar: Calendar,
  flame: Flame,
  target: Target,
  trophy: Trophy,
  journal: NotebookPen,
  note: FileText,
  question: HelpCircle,
  gift: Gift,
  cart: ShoppingCart,
  heart: Heart,
  film: Clapperboard,
  book: BookOpen,
  grad: GraduationCap,
  star: Star,
  sparkles: Sparkles,
  home: Home,
  plane: Plane,
  wallet: Wallet,
  coffee: Coffee,
  dumbbell: Dumbbell,
  utensils: Utensils,
  music: Music,
  camera: Camera,
  briefcase: Briefcase,
  compass: Compass,
  palette: Palette,
  sun: Sun,
};

export interface IconCategory {
  id: string;
  label: string;
  icons: string[];
}

export const ICON_CATEGORIES: IconCategory[] = [
  {
    id: 'default',
    label: 'Domyślne',
    icons: ['list', 'check', 'calendar', 'flame', 'trophy', 'journal', 'note', 'question', 'target', 'gift', 'cart', 'heart', 'film', 'book', 'grad'],
  },
  {
    id: 'productivity',
    label: 'Zadania i studia',
    icons: ['check', 'list', 'calendar', 'target', 'grad', 'briefcase', 'file', 'wallet', 'star', 'sparkles'].filter(
      (k) => k in ICON_MAP,
    ),
  },
  {
    id: 'lifestyle',
    label: 'Hobby i dom',
    icons: ['home', 'cart', 'utensils', 'coffee', 'dumbbell', 'book', 'film', 'music', 'camera', 'palette'],
  },
  {
    id: 'couple',
    label: 'Związek i podróże',
    icons: ['heart', 'gift', 'plane', 'compass', 'sun', 'sparkles', 'star', 'question', 'journal'],
  },
];

export interface ListTemplate {
  kind: ListKind;
  title: string;
  defaultName: string;
  subtitle: string;
  defaultIcon: string;
  features: string[];
  category: 'plan' | 'goals' | 'writing' | 'collections' | 'couple';
}

export const LIST_TEMPLATES: ListTemplate[] = [
  {
    kind: 'daily_tasks',
    title: 'Zadania codzienne',
    defaultName: 'Zadania codzienne',
    subtitle: 'Twoja rutyna, świeża każdego dnia',
    defaultIcon: 'check',
    features: ['Osobna lista na każdy dzień', 'Przenoszenie nieukończonych', 'Historia ukończonych'],
    category: 'plan',
  },
  {
    kind: 'checklist',
    title: 'Checklista',
    defaultName: 'Checklista',
    subtitle: 'Prosta lista kontrolna do wszystkiego',
    defaultIcon: 'list',
    features: ['Odhaczanie i priorytety', 'Podświetlanie ważnych', 'Historia ukończonych'],
    category: 'plan',
  },
  {
    kind: 'events',
    title: 'Wydarzenia',
    defaultName: 'Kalendarz',
    subtitle: 'Śledź nadchodzące plany i spotkania',
    defaultIcon: 'calendar',
    features: ['Oś czasu z linią Teraz', 'Powtarzanie TP/TN', 'Wspólne wolne okna'],
    category: 'plan',
  },
  {
    kind: 'habits',
    title: 'Nawyki',
    defaultName: 'Nawyki',
    subtitle: 'Buduj serie, które zostają na dłużej',
    defaultIcon: 'flame',
    features: ['Woda, minuty i razy', '7-dniowe ikony i serie', 'Wykresy i heatmapa'],
    category: 'goals',
  },
  {
    kind: 'resolutions',
    title: 'Postanowienia',
    defaultName: 'Postanowienia 2027',
    subtitle: 'Uczyń ten rok wyjątkowym',
    defaultIcon: 'target',
    features: ['Słowo roku', 'Mierzalne cele (np. PLN)', 'Siatka postępu Twój rok'],
    category: 'goals',
  },
  {
    kind: 'groceries',
    title: 'Zakupy',
    defaultName: 'Zakupy',
    subtitle: 'Nigdy więcej nie zapomnij o produkcie',
    defaultIcon: 'cart',
    features: ['Ilości i jednostki', 'Live sync w sklepie', 'Ponowne użycie kupionych'],
    category: 'collections',
  },
  {
    kind: 'wishlist',
    title: 'Lista życzeń',
    defaultName: 'Lista życzeń',
    subtitle: 'Zapisuj rzeczy, o których marzysz',
    defaultIcon: 'heart',
    features: ['Ceny i galeria zdjęć', 'Odczekaj przed zakupem', 'Tajna rezerwacja prezentu'],
    category: 'collections',
  },
  {
    kind: 'watchlist',
    title: 'Filmy i seriale',
    defaultName: 'Filmy i seriale',
    subtitle: 'Wszystko, co chcecie obejrzeć',
    defaultIcon: 'film',
    features: ['Śledzenie sezonów S1/S2', 'Oceny 5 gwiazdek', 'Koło losowania seansu'],
    category: 'collections',
  },
  {
    kind: 'books',
    title: 'Książki',
    defaultName: 'Biblioteczka',
    subtitle: 'Wszystko, co chcesz przeczytać',
    defaultIcon: 'book',
    features: ['Drewniana półka z grzbietami', 'Statusy i gatunki', 'Koło losowania lektury'],
    category: 'collections',
  },
  {
    kind: 'gift_calendar',
    title: 'Kalendarz niespodzianek',
    defaultName: 'Kalendarz niespodzianek',
    subtitle: 'Mały prezent za każdym okienkiem',
    defaultIcon: 'gift',
    features: ['Okienko na każdy dzień', 'Zdjęcia, cytaty i Polaroidy', 'Pocztówki Air Mail'],
    category: 'couple',
  },
  {
    kind: 'notes',
    title: 'Notatki',
    defaultName: 'Notatki',
    subtitle: 'Pisz dowolnie, z checklistami w środku',
    defaultIcon: 'note',
    features: ['Przypinanie notatek', 'Checklisty w treści', 'Wspólne i prywatne'],
    category: 'writing',
  },
  {
    kind: 'journal',
    title: 'Dziennik',
    defaultName: 'Mój dziennik',
    subtitle: 'Strona i rysunek na każdy dzień',
    defaultIcon: 'journal',
    features: ['Ściśle prywatny', 'Nastrój dnia', 'Szkicownik i kalendarz'],
    category: 'writing',
  },
  {
    kind: 'questions',
    title: 'Pytania',
    defaultName: 'Pytania dla nas',
    subtitle: 'Pytaj, odpowiadaj i poznawajcie się lepiej',
    defaultIcon: 'question',
    features: ['Lista lub tryb kart', 'Wspólne odpowiedzi', 'Śledzenie postępu'],
    category: 'couple',
  },
  {
    kind: 'pwr',
    title: 'Strefa PWr',
    defaultName: 'Studia PWr',
    subtitle: 'Tygodnie TP/TN, egzaminy i import .ics',
    defaultIcon: 'grad',
    features: ['Tygodnie TP / TN', 'Import planu z USOS/JSOS', 'Odliczanie do sesji'],
    category: 'plan',
  },
  {
    kind: 'dates',
    title: 'Randki i Bucket List',
    defaultName: 'Pomysły na randki',
    subtitle: 'Miejsca do odwiedzenia i koło losowania',
    defaultIcon: 'compass',
    features: ['Losowanie randki kołem', 'Miejsca i marzenia', 'Filtry budżetu'],
    category: 'couple',
  },
  {
    kind: 'budget',
    title: 'Budżet i wydatki',
    defaultName: 'Wspólny budżet',
    subtitle: 'Wydatki miesięczne i rozliczenie 50/50',
    defaultIcon: 'wallet',
    features: ['Rozliczenie pary 50/50', 'Podsumowanie miesiąca', 'Kategorie wydatków'],
    category: 'collections',
  },
  {
    kind: 'couple',
    title: 'Licznik związku',
    defaultName: 'Nasze chwile',
    subtitle: 'Dni razem, rocznice i ważne daty',
    defaultIcon: 'sparkles',
    features: ['Dni i lata razem', 'Odliczanie do rocznic', 'Oś ważnych dat'],
    category: 'couple',
  },
  {
    kind: 'challenges',
    title: 'Wyzwania',
    defaultName: 'Wyzwania',
    subtitle: 'Jednodniowe i długoterminowe cele dla Was',
    defaultIcon: 'trophy',
    features: ['Wyzwania na dziś i do końca roku', 'Rzucanie wyzwań partnerowi', 'Postęp, cele liczbowe i nagrody'],
    category: 'goals',
  },
];

export function getTemplateByKind(kind: ListKind): ListTemplate {
  return LIST_TEMPLATES.find((t) => t.kind === kind) ?? LIST_TEMPLATES[0];
}
