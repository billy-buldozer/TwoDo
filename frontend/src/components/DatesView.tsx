import { useMemo, useState, type FormEvent } from 'react';
import { Check, Compass, MapPin, MoreHorizontal, Shuffle, Sparkles, Trash2, X } from 'lucide-react';
import { datesApi } from '../lib/api';
import { pluralPl } from '../lib/pastels';
import type { DateBudget, DateIdea, DateKind } from '../types';
import { BottomSearchFab, ProgressRing, SpinWheelModal, ViewHeader } from './PlanawayUI';

interface DatesViewProps {
  listId?: number;
  listTitle?: string;
  items: DateIdea[];
  onRefresh: () => void;
  onBack: () => void;
  onEditList?: () => void;
}

const KIND_META: Record<DateKind, { label: string; emoji: string }> = {
  date: { label: 'Randka', emoji: '💕' },
  place: { label: 'Miejsce', emoji: '📍' },
  bucket: { label: 'Bucket List', emoji: '✨' },
};

const BUDGET_META: Record<DateBudget, string> = {
  free: 'Darmowe',
  '€': '€ (tanio)',
  '€€': '€€ (średnio)',
  '€€€': '€€€ (wyjątkowo)',
};

export function DatesView({ listId, listTitle, items, onRefresh, onBack, onEditList }: DatesViewProps) {
  const [filter, setFilter] = useState<'all' | DateKind | 'done'>('all');
  const [search, setSearch] = useState('');
  const [showWheel, setShowWheel] = useState(false);

  // Create / edit modal
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<DateIdea | null>(null);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<DateKind>('date');
  const [budget, setBudget] = useState<DateBudget>('€');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');

  const filtered = useMemo(() => {
    return items.filter((it) => {
      if (filter === 'done') {
        if (!it.completed) return false;
      } else {
        if (it.completed) return false;
        if (filter !== 'all' && it.kind !== filter) return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (!it.title.toLowerCase().includes(q) && !(it.location ?? '').toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [items, filter, search]);

  const doneCount = items.filter((i) => i.completed).length;
  const pct = items.length ? Math.round((doneCount / items.length) * 100) : 0;
  const wheelCandidates = items.filter((i) => !i.completed);

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setKind('date');
    setBudget('€');
    setLocation('');
    setNotes('');
    setShowModal(true);
  };

  const openEdit = (it: DateIdea) => {
    setEditing(it);
    setTitle(it.title);
    setKind(it.kind);
    setBudget(it.budget);
    setLocation(it.location ?? '');
    setNotes(it.notes ?? '');
    setShowModal(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const payload = {
      title: title.trim(),
      kind,
      budget,
      location: location.trim() || null,
      notes: notes.trim() || null,
      list_id: listId ?? null,
    };
    if (editing) {
      await datesApi.update(editing.id, payload);
    } else {
      await datesApi.create(payload);
    }
    setShowModal(false);
    onRefresh();
  };

  return (
    <div className="space-y-4 pb-24 animate-fade-up">
      <ViewHeader
        title={listTitle || 'Randki i Bucket List'}
        onBack={onBack}
        right={
          <>
            <button
              onClick={() => setShowWheel(true)}
              className="h-9 px-3 rounded-full bg-[#EBF2FF] text-[#3B6EF6] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" /> Losuj
            </button>
            {onEditList && (
              <button onClick={onEditList} className="ios-circle-btn" title="Ustawienia listy">
                <MoreHorizontal className="w-5 h-5" />
              </button>
            )}
          </>
        }
      />

      {/* Planaway Progress Summary Card */}
      <div className="ios-inset rounded-[24px] p-4 flex items-center gap-4">
        <ProgressRing value={pct} size={56} strokeWidth={5}>
          <span className="text-sm font-bold text-[#3B6EF6]">{doneCount}</span>
        </ProgressRing>
        <div className="flex-1 min-w-0 space-y-1">
          <p className="text-[15px] font-bold text-[#111827]">
            {doneCount} z {items.length} zrealizowanych
          </p>
          <p className="text-xs text-[#6B7280]">
            {pluralPl(wheelCandidates.length, 'pomysł czeka', 'pomysły czekają', 'pomysłów czeka')} na wspólną przygodę!
          </p>
          <div className="h-1.5 rounded-full bg-[#E5EAF4] overflow-hidden">
            <div className="h-full rounded-full bg-[#3B6EF6]" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {([
          ['all', 'Wszystkie'],
          ['date', '💕 Randki'],
          ['place', '📍 Miejsca'],
          ['bucket', '✨ Bucket List'],
          ['done', `✓ Zrobione (${doneCount})`],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
              filter === key
                ? 'bg-[#DCE8FD] text-[#2554D6]'
                : 'bg-white text-[#6B7280] border border-slate-200/70'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Ideas List */}
      <div className="space-y-2.5">
        {filtered.length === 0 ? (
          <div className="ios-card rounded-[24px] p-8 text-center space-y-1.5">
            <Compass className="w-8 h-8 text-[#3B6EF6]/50 mx-auto" />
            <p className="text-sm font-semibold text-[#374151]">Brak pomysłów w tej zakładce</p>
            <p className="text-xs text-[#9CA3AF]">
              Dodaj pomysły na randki, restauracje lub wspólne marzenia — potem zakręć kołem!
            </p>
          </div>
        ) : (
          filtered.map((item) => {
            const meta = KIND_META[item.kind] ?? KIND_META.date;
            return (
              <div key={item.id} className="ios-card rounded-[22px] p-3.5 flex items-center gap-3">
                <button
                  onClick={() => datesApi.update(item.id, { completed: !item.completed }).then(onRefresh)}
                  className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 cursor-pointer ${
                    item.completed
                      ? 'bg-[#3B6EF6] border-[#3B6EF6] text-white'
                      : 'border-[#3B6EF6]/60 bg-white'
                  }`}
                >
                  {item.completed && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </button>
                <button onClick={() => openEdit(item)} className="flex-1 min-w-0 text-left cursor-pointer">
                  <p
                    className={`text-[15px] font-bold truncate ${
                      item.completed ? 'line-through text-[#9CA3AF]' : 'text-[#111827]'
                    }`}
                  >
                    {item.title}
                  </p>
                  <div className="flex items-center gap-2 text-[11px] text-[#6B7280] mt-0.5 flex-wrap">
                    <span>
                      {meta.emoji} {meta.label}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#EBF2FF] text-[#2554D6] font-semibold">
                      {item.budget === 'free' ? 'Gratis' : item.budget}
                    </span>
                    {item.location && (
                      <span className="inline-flex items-center gap-0.5 truncate">
                        <MapPin className="w-3 h-3" /> {item.location}
                      </span>
                    )}
                  </div>
                </button>
              </div>
            );
          })
        )}
      </div>

      <BottomSearchFab
        query={search}
        onQueryChange={setSearch}
        placeholder="Szukaj pomysłów na randki..."
        onAdd={openCreate}
      />

      {/* SPIN WHEEL: PICK OUR NEXT DATE! */}
      {showWheel && (
        <SpinWheelModal
          title="Wylosuj naszą randkę"
          subtitle={`W puli • ${pluralPl(wheelCandidates.length, 'pomysł', 'pomysły', 'pomysłów')}`}
          options={wheelCandidates.map((d) => ({
            id: d.id,
            label: d.title,
            subtitle: `${KIND_META[d.kind]?.label ?? 'Randka'} • ${d.location || BUDGET_META[d.budget]}`,
          }))}
          resultPrefix="Pomysł na dzisiaj"
          ctaLabel="Zrealizowane! ✓"
          icon={<Sparkles className="w-5 h-5" />}
          onSelect={async (opt) => {
            await datesApi.update(Number(opt.id), { completed: true });
            setShowWheel(false);
            onRefresh();
          }}
          onClose={() => setShowWheel(false)}
        />
      )}

      {/* CREATE / EDIT MODAL */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={handleSave}
            className="w-full max-w-md rounded-[30px] bg-[#F6F7FB] p-4 space-y-3.5 shadow-2xl animate-fade-up"
          >
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => setShowModal(false)} className="ios-circle-btn">
                <X className="w-4 h-4" />
              </button>
              <h3 className="text-[16px] font-bold text-[#111827]">Pomysł na randkę</h3>
              <div className="flex items-center gap-2">
                {editing && (
                  <button
                    type="button"
                    onClick={async () => {
                      await datesApi.remove(editing.id);
                      setShowModal(false);
                      onRefresh();
                    }}
                    className="ios-circle-btn !text-rose-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="submit"
                  className="w-9 h-9 rounded-full bg-[#3B6EF6] text-white flex items-center justify-center shadow-md cursor-pointer"
                >
                  <Check className="w-4 h-4 stroke-[2.5]" />
                </button>
              </div>
            </div>

            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Np. Piknik o zachodzie słońca, Lot balonem..."
              required
              className="w-full px-4 py-3.5 rounded-[18px] bg-white border border-[#DCE8FD] text-[15px] font-semibold"
            />

            <div className="ios-card rounded-[20px] p-3.5 space-y-3">
              <p className="text-xs font-semibold text-[#6B7280]">Rodzaj</p>
              <div className="grid grid-cols-3 gap-2">
                {(['date', 'place', 'bucket'] as DateKind[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setKind(k)}
                    className={`py-2 rounded-full text-xs font-semibold cursor-pointer ${
                      kind === k ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-[#F4F6FA] text-[#374151]'
                    }`}
                  >
                    {KIND_META[k].emoji} {KIND_META[k].label}
                  </button>
                ))}
              </div>

              <p className="text-xs font-semibold text-[#6B7280] pt-1">Budżet</p>
              <div className="grid grid-cols-4 gap-1.5">
                {(['free', '€', '€€', '€€€'] as DateBudget[]).map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setBudget(b)}
                    className={`py-2 rounded-full text-xs font-semibold cursor-pointer ${
                      budget === b ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-[#F4F6FA] text-[#374151]'
                    }`}
                  >
                    {b === 'free' ? 'Gratis' : b}
                  </button>
                ))}
              </div>

              <input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Lokalizacja / miasto (opcjonalnie)"
                className="w-full px-3 py-2 rounded-xl bg-[#F6F7FB] text-xs"
              />
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                placeholder="Szczegóły lub inspiracja..."
                className="w-full px-3 py-2 rounded-xl bg-[#F6F7FB] text-xs"
              />
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
