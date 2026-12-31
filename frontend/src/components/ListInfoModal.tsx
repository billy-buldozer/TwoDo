import { useState, type FormEvent } from 'react';
import { Check, Plus, Trash2, X } from 'lucide-react';
import {
  getAccentCssVars,
  getTemplateByKind,
  ICON_CATEGORIES,
  ICON_MAP,
  THEME_PRESETS,
} from '../lib/theme';
import type { ListKind, UserList, Visibility } from '../types';

interface ListInfoModalProps {
  mode: 'create' | 'edit';
  kind: ListKind;
  existing?: UserList | null;
  appThemeHex: string;
  onSave: (payload: {
    name: string;
    icon: string;
    color: string;
    visibility: Visibility;
    settings: Record<string, unknown>;
  }) => Promise<void>;
  onDelete?: () => Promise<void>;
  onClose: () => void;
}

export function ListInfoModal({
  mode,
  kind,
  existing,
  appThemeHex,
  onSave,
  onDelete,
  onClose,
}: ListInfoModalProps) {
  const tpl = getTemplateByKind(kind);

  const [name, setName] = useState(existing?.name ?? tpl.defaultName);
  const [icon, setIcon] = useState(existing?.icon ?? tpl.defaultIcon);
  const [iconCat, setIconCat] = useState(ICON_CATEGORIES[0].id);
  const [color, setColor] = useState(existing?.color ?? 'app');
  const [visibility, setVisibility] = useState<Visibility>(
    kind === 'journal' ? 'private' : existing?.visibility ?? 'shared',
  );
  const [carryOver, setCarryOver] = useState<boolean>(
    Boolean(existing?.settings?.carry_over_unfinished ?? true),
  );
  const [pinnedWidget, setPinnedWidget] = useState<boolean>(
    Boolean(existing?.settings?.pinned_widget ?? false),
  );
  const [wordOfYear, setWordOfYear] = useState<string>(
    String(existing?.settings?.word_of_the_year ?? 'Razem'),
  );
  const [targetYear, setTargetYear] = useState<string>(
    String(existing?.settings?.target_year ?? 2027),
  );
  const [saving, setSaving] = useState(false);

  const resolvedHex = color === 'app' ? appThemeHex : color;
  const previewVars = getAccentCssVars(resolvedHex);
  const PreviewIcon = ICON_MAP[icon] ?? ICON_MAP.check;

  const activeIcons =
    ICON_CATEGORIES.find((c) => c.id === iconCat)?.icons ?? ICON_CATEGORIES[0].icons;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const settings: Record<string, unknown> = {
        ...(existing?.settings ?? {}),
        pinned_widget: pinnedWidget,
      };
      if (kind === 'daily_tasks') {
        settings.carry_over_unfinished = carryOver;
      }
      if (kind === 'resolutions') {
        settings.word_of_the_year = wordOfYear.trim() || 'Razem';
        settings.target_year = Number(targetYear) || 2027;
      }
      await onSave({
        name: name.trim(),
        icon,
        color,
        visibility: kind === 'journal' ? 'private' : visibility,
        settings,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/35 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-3"
      style={previewVars as React.CSSProperties}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md max-h-[92dvh] rounded-t-[34px] sm:rounded-[34px] bg-[#F6F7FB] flex flex-col overflow-hidden shadow-2xl animate-fade-up"
      >
        {/* Top Bar (exact match to Screenshot 3: X | List Info | Trash | Checkmark) */}
        <div className="px-5 pt-4 pb-3 flex items-center justify-between">
          <button type="button" onClick={onClose} className="ios-circle-btn" aria-label="Zamknij">
            <X className="w-5 h-5" />
          </button>
          <h2 className="text-[17px] font-bold text-[#111827]">
            {mode === 'create' ? 'Nowa lista' : 'Szczegóły listy'}
          </h2>
          <div className="flex items-center gap-2">
            {mode === 'edit' && onDelete && (
              <button
                type="button"
                onClick={onDelete}
                className="ios-circle-btn !text-rose-500"
                aria-label="Usuń listę"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="w-10 h-10 rounded-full bg-[#3B6EF6] text-white flex items-center justify-center shadow-md cursor-pointer disabled:opacity-60"
              aria-label="Zapisz"
            >
              <Check className="w-5 h-5 stroke-[2.5]" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 pb-8 space-y-6">
          {/* Glowing Center Icon Preview + Rounded Name Input (Screenshot 3!) */}
          <div className="flex flex-col items-center space-y-5 pt-2">
            <div
              className="w-24 h-24 rounded-full flex items-center justify-center transition-all"
              style={{
                backgroundColor: 'var(--accent-highlight)',
                boxShadow: '0 10px 30px -8px var(--accent-glow)',
              }}
            >
              <div className="w-12 h-12 rounded-full bg-[#3B6EF6] text-white flex items-center justify-center shadow-sm">
                <PreviewIcon className="w-6 h-6" />
              </div>
            </div>

            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={tpl.defaultName}
              required
              className="w-full px-5 py-3.5 rounded-full bg-white border-2 border-[#DCE8FD] text-[16px] font-semibold text-[#111827] focus:outline-none focus:border-[#3B6EF6]"
            />
          </div>

          {/* ICON SECTION (Screenshot 3!) */}
          <div className="space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#8E95A5] px-1">Ikona</p>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {ICON_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setIconCat(c.id)}
                  className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer border transition-all ${
                    iconCat === c.id
                      ? 'bg-[#DCE8FD] text-[#2554D6] border-[#C5DAFC]'
                      : 'bg-white text-[#374151] border-slate-200/70'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-5 gap-3 pt-1">
              {activeIcons.map((icKey) => {
                const Ic = ICON_MAP[icKey];
                if (!Ic) return null;
                const active = icon === icKey;
                return (
                  <button
                    key={icKey}
                    type="button"
                    onClick={() => setIcon(icKey)}
                    className={`aspect-square rounded-full flex items-center justify-center transition-all cursor-pointer ${
                      active
                        ? 'bg-[#DCE8FD] text-[#3B6EF6] ring-2 ring-[#3B6EF6] scale-105'
                        : 'bg-[#EBF2FF] text-[#3B6EF6] hover:scale-105'
                    }`}
                  >
                    <Ic className="w-5 h-5" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* COLOR SECTION (App + Full Palette + Custom Picker — ALL FREE!) */}
          <div className="space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#8E95A5] px-1">Kolor</p>
            <div className="flex items-center gap-3 flex-wrap">
              {/* "App" (follows global Theme) */}
              <button
                type="button"
                onClick={() => setColor('app')}
                className="flex flex-col items-center gap-1 cursor-pointer"
              >
                <span
                  className={`w-12 h-12 rounded-full flex items-center justify-center transition-all ${
                    color === 'app' ? 'ring-2 ring-offset-2 ring-[#3B6EF6]' : ''
                  }`}
                  style={{ backgroundColor: `${appThemeHex}22` }}
                >
                  <span className="w-6 h-6 rounded-full" style={{ backgroundColor: appThemeHex }} />
                </span>
                <span className="text-[10px] font-semibold text-[#6B7280]">Motyw</span>
              </button>

              {THEME_PRESETS.map((preset) => {
                const selected = color.toLowerCase() === preset.hex.toLowerCase();
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setColor(preset.hex)}
                    title={preset.name}
                    className="flex flex-col items-center gap-1 cursor-pointer"
                  >
                    <span
                      className={`w-12 h-12 rounded-full flex items-center justify-center transition-all ${
                        selected ? 'ring-2 ring-offset-2 scale-105' : ''
                      }`}
                      style={{
                        backgroundColor: `${preset.hex}22`,
                        ['--tw-ring-color' as string]: preset.hex,
                      }}
                    >
                      <span className="w-6 h-6 rounded-full" style={{ backgroundColor: preset.hex }} />
                    </span>
                    <span className="text-[10px] font-medium text-transparent select-none">•</span>
                  </button>
                );
              })}

              {/* Custom Hex Color Picker (+) */}
              <label className="flex flex-col items-center gap-1 cursor-pointer" title="Własny kolor">
                <span className="w-12 h-12 rounded-full border-2 border-dashed border-slate-300 flex items-center justify-center text-[#6B7280] hover:border-[#3B6EF6] relative overflow-hidden">
                  <Plus className="w-5 h-5" />
                  <input
                    type="color"
                    value={resolvedHex}
                    onChange={(e) => setColor(e.target.value)}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                  />
                </span>
                <span className="text-[10px] font-semibold text-[#6B7280]">Własny</span>
              </label>
            </div>
          </div>

          {/* VISIBILITY SECTION (TwoDo Couple feature!) */}
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#8E95A5] px-1">Dostępność</p>
            {kind === 'journal' ? (
              <div className="ios-card rounded-[20px] px-4 py-3 text-xs font-medium text-[#6B7280]">
                🔒 Dziennik jest zawsze ściśle prywatny — tylko Ty widzisz swoje wpisy.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setVisibility('shared')}
                  className={`py-3 rounded-2xl text-xs font-semibold cursor-pointer transition-all ${
                    visibility === 'shared'
                      ? 'bg-[#DCE8FD] text-[#2554D6] ring-1 ring-[#3B6EF6]/30'
                      : 'bg-white text-[#6B7280]'
                  }`}
                >
                  💕 Wspólna (dla dwojga)
                </button>
                <button
                  type="button"
                  onClick={() => setVisibility('private')}
                  className={`py-3 rounded-2xl text-xs font-semibold cursor-pointer transition-all ${
                    visibility === 'private'
                      ? 'bg-[#DCE8FD] text-[#2554D6] ring-1 ring-[#3B6EF6]/30'
                      : 'bg-white text-[#6B7280]'
                  }`}
                >
                  🔒 Prywatna (tylko moja)
                </button>
              </div>
            )}
          </div>

          {/* HOME WIDGET TOGGLE (Pin any list as a live widget on Home Screen!) */}
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#8E95A5] px-1">
              Widżet na ekranie głównym
            </p>
            <div className="ios-card rounded-[22px] p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[15px] font-semibold text-[#111827]">
                  📌 Przypnij jako widżet
                </span>
                <button
                  type="button"
                  onClick={() => setPinnedWidget((v) => !v)}
                  className={`w-12 h-7 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
                    pinnedWidget ? 'bg-[#3B6EF6]' : 'bg-[#D1D5DB]'
                  }`}
                >
                  <div
                    className={`w-6 h-6 rounded-full bg-white shadow transition-transform ${
                      pinnedWidget ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
              <p className="text-xs text-[#6B7280] leading-relaxed">
                Wyświetla aktywny podgląd tej listy bezpośrednio na ekranie głównym (z szybkim odhaczaniem i licznikami).
              </p>
            </div>
          </div>

          {/* TEMPLATE-SPECIFIC SETTINGS (Screenshot 3: Carry Over Unfinished Tasks!) */}
          {kind === 'daily_tasks' && (
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#8E95A5] px-1">Zadania</p>
              <div className="ios-card rounded-[22px] p-4 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[15px] font-semibold text-[#111827]">
                    Przenoś nieukończone zadania
                  </span>
                  <button
                    type="button"
                    onClick={() => setCarryOver((v) => !v)}
                    className={`w-12 h-7 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
                      carryOver ? 'bg-[#3B6EF6]' : 'bg-[#D1D5DB]'
                    }`}
                  >
                    <div
                      className={`w-6 h-6 rounded-full bg-white shadow transition-transform ${
                        carryOver ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
                <p className="text-xs text-[#6B7280] leading-relaxed">
                  Nieukończone zadania z ostatnich 7 dni automatycznie przechodzą na dziś, gdy otwierasz aplikację.
                </p>
              </div>
            </div>
          )}

          {kind === 'resolutions' && (
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#8E95A5] px-1">
                Personalizacja postanowień
              </p>
              <div className="ios-card rounded-[22px] p-4 grid grid-cols-3 gap-2.5">
                <div>
                  <label className="text-[11px] font-semibold text-[#6B7280]">Rok</label>
                  <input
                    type="number"
                    inputMode="numeric"
                    step="1"
                    value={targetYear}
                    onChange={(e) => setTargetYear(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-[#F6F7FB] text-sm font-bold"
                  />
                </div>
                <div className="col-span-2">
                  <label className="text-[11px] font-semibold text-[#6B7280]">Słowo roku</label>
                  <input
                    value={wordOfYear}
                    onChange={(e) => setWordOfYear(e.target.value)}
                    placeholder="np. best self, Razem, Spokój"
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-[#F6F7FB] font-editorial italic text-sm font-semibold"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
