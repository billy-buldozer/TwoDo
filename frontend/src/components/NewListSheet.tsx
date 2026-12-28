import { useMemo, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { ICON_MAP, LIST_TEMPLATES, type ListTemplate } from '../lib/theme';

interface NewListSheetProps {
  onPickTemplate: (template: ListTemplate) => void;
  onClose: () => void;
}

const CATEGORIES = [
  { id: 'all', label: 'Wszystkie' },
  { id: 'plan', label: 'Planowanie' },
  { id: 'goals', label: 'Cele' },
  { id: 'collections', label: 'Kolekcje' },
  { id: 'couple', label: 'Dla par' },
  { id: 'writing', label: 'Pisanie' },
] as const;

export function NewListSheet({ onPickTemplate, onClose }: NewListSheetProps) {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<(typeof CATEGORIES)[number]['id']>('all');

  const filtered = useMemo(() => {
    return LIST_TEMPLATES.filter((t) => {
      if (cat !== 'all' && t.category !== cat) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        if (
          !t.title.toLowerCase().includes(q) &&
          !t.subtitle.toLowerCase().includes(q) &&
          !t.features.some((f) => f.toLowerCase().includes(q))
        ) {
          return false;
        }
      }
      return true;
    });
  }, [query, cat]);

  return (
    <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-3">
      <div className="w-full max-w-lg h-[92dvh] sm:h-[88dvh] rounded-t-[34px] sm:rounded-[34px] bg-[#F6F7FB] flex flex-col overflow-hidden shadow-2xl animate-fade-up">
        {/* Top Bar (exact Planaway "New List" header) */}
        <div className="px-5 pt-4 pb-3 space-y-3 bg-[#F6F7FB]/95 backdrop-blur-md border-b border-slate-200/50">
          <div className="flex items-center justify-between">
            <button onClick={onClose} className="ios-circle-btn" aria-label="Zamknij">
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-[19px] font-bold text-[#111827] tracking-tight">Nowa lista</h2>
            <div className="w-10" />
          </div>

          {/* Search List Kinds pill */}
          <div className="ios-search-pill h-12 rounded-full px-4 flex items-center gap-2.5">
            <Search className="w-4 h-4 text-[#8E95A5] shrink-0" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Szukaj rodzajów list..."
              className="w-full bg-transparent text-[15px] font-medium text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none"
            />
          </div>

          {/* Category Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                onClick={() => setCat(c.id)}
                className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  cat === c.id
                    ? 'bg-[#DCE8FD] text-[#2554D6]'
                    : 'bg-white text-[#6B7280] border border-slate-200/60'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Planaway Template Cards */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2.5 pb-10">
          {filtered.map((tpl) => {
            const Icon = ICON_MAP[tpl.defaultIcon] ?? ICON_MAP.check;
            return (
              <div
                key={tpl.kind}
                onClick={() => onPickTemplate(tpl)}
                className="ios-card rounded-[24px] px-4 py-3.5 hover:border-[#C5DAFC] transition-all active:scale-[0.99] cursor-pointer"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-12 h-12 rounded-full bg-[#DCE8FD] text-[#3B6EF6] flex items-center justify-center shrink-0 shadow-[0_6px_16px_-6px_var(--accent-glow)]">
                      <Icon className="w-6 h-6" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-[16px] font-bold text-[#111827] leading-tight">{tpl.title}</h3>
                      <p className="text-xs font-medium text-[#6B7280] mt-0.5 truncate">{tpl.subtitle}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onPickTemplate(tpl);
                    }}
                    className="w-9 h-9 rounded-full bg-[#DCE8FD] text-[#2554D6] flex items-center justify-center shrink-0 hover:bg-[#3B6EF6] hover:text-white transition-colors cursor-pointer"
                    aria-label={`Dodaj ${tpl.title}`}
                  >
                    <Plus className="w-5 h-5 stroke-[2.5]" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
