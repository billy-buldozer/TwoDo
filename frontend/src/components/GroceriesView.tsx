import { useMemo, useState, type FormEvent } from 'react';
import { Check, History, MoreHorizontal, RotateCcw, Trash2, X } from 'lucide-react';
import { groceriesApi } from '../lib/api';
import { GROCERY_CATEGORIES, pluralPl } from '../lib/pastels';
import type { GroceryItem, User, Visibility } from '../types';
import { BottomSearchFab, ViewHeader } from './PlanawayUI';

interface GroceriesViewProps {
  listId?: number;
  listTitle?: string;
  items: GroceryItem[];
  user: User;
  partner: User | null;
  partnerOnline: boolean;
  onRefresh: () => void;
  onBack?: () => void;
  onEditList?: () => void;
}

const UNIT_CHIPS = ['szt.', 'g', 'kg', 'ml', 'L', 'opak.'];

export function GroceriesView({
  listId,
  listTitle,
  items,
  partner,
  partnerOnline,
  onRefresh,
  onBack,
  onEditList,
}: GroceriesViewProps) {
  const [search, setSearch] = useState('');
  const [showCompleted, setShowCompleted] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<GroceryItem | null>(null);

  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('szt.');
  const [category, setCategory] = useState('Warzywa i owoce');
  const [notes, setNotes] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('shared');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    if (!search.trim()) return items;
    const q = search.trim().toLowerCase();
    return items.filter((i) => i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q));
  }, [items, search]);

  const unchecked = filtered.filter((i) => !i.checked);
  const checked = filtered.filter((i) => i.checked);

  const groupedUnchecked = useMemo(() => {
    const map: Record<string, GroceryItem[]> = {};
    for (const item of unchecked) {
      if (!map[item.category]) map[item.category] = [];
      map[item.category].push(item);
    }
    return Object.entries(map);
  }, [unchecked]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setQuantity('1');
    setUnit('szt.');
    setCategory('Warzywa i owoce');
    setNotes('');
    setVisibility('shared');
    setShowModal(true);
  };

  const openEdit = (item: GroceryItem) => {
    setEditing(item);
    setName(item.name);
    setQuantity(String(item.quantity));
    setUnit(item.unit);
    setCategory(item.category);
    setNotes(item.notes ?? '');
    setVisibility(item.visibility);
    setShowModal(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        quantity: Math.max(0.01, Number(quantity.replace(',', '.')) || 1),
        unit,
        category,
        notes: notes.trim() || null,
        visibility,
        list_id: listId ?? null,
      };
      if (editing) {
        await groceriesApi.update(editing.id, payload);
      } else {
        await groceriesApi.create(payload);
      }
      setShowModal(false);
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (item: GroceryItem) => {
    await groceriesApi.update(item.id, { checked: !item.checked });
    onRefresh();
  };

  const handleClearChecked = async () => {
    await groceriesApi.clearChecked();
    onRefresh();
  };

  return (
    <div className="space-y-4 pb-20 animate-fade-up">
      <ViewHeader
        title={listTitle || 'Zakupy'}
        onBack={onBack}
        right={
          <>
            <button
              onClick={() => setShowCompleted(true)}
              className="ios-circle-btn"
              title="Historia kupionych"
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

      {/* Summary Banner */}
      <div className="ios-inset rounded-[22px] p-4 flex items-center justify-between gap-3">
        <div>
          <p className="text-base font-bold text-[#111827]">
            {pluralPl(unchecked.length, 'produkt', 'produkty', 'produktów')} do kupienia
          </p>
          <p className="text-xs text-[#6B7280]">
            {partnerOnline && partner
              ? `🟢 ${partner.display_name} widzi zmiany na żywo`
              : checked.length > 0
                ? `${pluralPl(checked.length, 'produkt', 'produkty', 'produktów')} już w koszyku`
                : 'Wspólna lista na zakupy'}
          </p>
        </div>
        {checked.length > 0 && (
          <button
            onClick={handleClearChecked}
            className="px-3 py-1.5 rounded-full bg-white text-xs font-semibold text-[#3B6EF6] border border-[#DCE8FD] cursor-pointer"
          >
            Wyczyść ({checked.length})
          </button>
        )}
      </div>

      {/* Grouped Grocery Categories */}
      {groupedUnchecked.length === 0 ? (
        <div className="ios-card rounded-[22px] p-8 text-center space-y-1.5">
          <p className="text-sm font-semibold text-[#374151]">Koszyk jest pusty</p>
          <p className="text-xs text-[#9CA3AF]">Kliknij +, aby dodać produkty z ilością i jednostką.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedUnchecked.map(([cat, list]) => (
            <div key={cat} className="space-y-1.5">
              <p className="text-xs font-semibold text-[#6B7280] px-1">
                {cat} <span className="text-[#9CA3AF] ml-1">{list.length}</span>
              </p>
              <div className="space-y-1.5">
                {list.map((item) => (
                  <div
                    key={item.id}
                    className="ios-card rounded-[18px] px-3.5 py-3 flex items-center gap-3"
                  >
                    <button
                      onClick={() => handleToggle(item)}
                      className="w-6 h-6 rounded-full border-2 border-[#3B6EF6]/70 bg-white flex items-center justify-center shrink-0 cursor-pointer"
                    />
                    <button onClick={() => openEdit(item)} className="flex-1 min-w-0 text-left cursor-pointer">
                      <p className="text-[15px] font-medium text-[#111827] truncate">{item.name}</p>
                      {item.notes && <p className="text-[11px] text-[#6B7280] truncate">{item.notes}</p>}
                    </button>
                    <span className="px-2.5 py-1 rounded-full bg-[#F2F4F8] text-xs font-semibold text-[#374151] shrink-0">
                      {item.quantity} {item.unit}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Checked inline preview */}
      {checked.length > 0 && (
        <div className="space-y-1.5 pt-2">
          <p className="text-xs font-semibold text-[#9CA3AF] px-1">W koszyku ({checked.length})</p>
          {checked.map((item) => (
            <div
              key={item.id}
              className="rounded-[16px] bg-white/70 border border-slate-200/50 px-3.5 py-2.5 flex items-center gap-3"
            >
              <button
                onClick={() => handleToggle(item)}
                className="w-5 h-5 rounded-full bg-[#3B6EF6] text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Check className="w-3 h-3 stroke-[3]" />
              </button>
              <span className="flex-1 text-sm line-through text-[#9CA3AF] truncate">{item.name}</span>
              <span className="text-xs font-medium text-[#9CA3AF]">
                {item.quantity} {item.unit}
              </span>
            </div>
          ))}
        </div>
      )}

      <BottomSearchFab
        query={search}
        onQueryChange={setSearch}
        placeholder="Szukaj produktów..."
        onAdd={openCreate}
      />

      {/* ITEM INFO MODAL (matches IMG_4304) */}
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
              <h3 className="text-[16px] font-bold text-[#111827]">Produkt</h3>
              <div className="flex items-center gap-2">
                {editing && (
                  <button
                    type="button"
                    onClick={async () => {
                      await groceriesApi.remove(editing.id);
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

            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Np. Banany, Mleko owsiane..."
              required
              className="w-full px-4 py-3.5 rounded-[18px] bg-white border border-[#DCE8FD] text-[15px] font-semibold text-[#111827] focus:outline-none"
            />

            {/* Quantity & Unit Chips (matches IMG_4304) */}
            <div className="ios-card rounded-[20px] p-3.5 space-y-3">
              <p className="text-xs font-semibold text-[#6B7280]">Ilość i jednostka</p>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full px-4 py-2.5 rounded-full bg-[#F6F7FB] text-center text-base font-bold text-[#111827]"
              />
              <div className="grid grid-cols-3 gap-2">
                {UNIT_CHIPS.map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setUnit(u)}
                    className={`py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                      unit === u
                        ? 'bg-[#DCE8FD] text-[#2554D6] ring-1 ring-[#3B6EF6]/30'
                        : 'bg-[#F6F7FB] text-[#374151]'
                    }`}
                  >
                    {u} {unit === u && '✓'}
                  </button>
                ))}
              </div>
            </div>

            {/* Category + Price/Note */}
            <div className="ios-card rounded-[20px] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#6B7280]">Dział w sklepie</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="text-xs font-semibold text-[#111827] bg-[#F6F7FB] px-3 py-1.5 rounded-xl"
                >
                  {GROCERY_CATEGORIES.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.emoji} {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Notatka lub cena (np. 6,99 zł / Lidl)"
                className="w-full px-3 py-2 rounded-xl bg-[#F6F7FB] text-xs text-[#111827]"
              />
            </div>
          </form>
        </div>
      )}

      {/* COMPLETED GROCERIES SHEET (Reuse past items!) */}
      {showCompleted && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
          <div className="w-full max-w-md rounded-[30px] bg-[#F6F7FB] p-4 space-y-4 shadow-2xl max-h-[82dvh] overflow-y-auto animate-fade-up">
            <div className="flex items-center justify-between">
              <button onClick={() => setShowCompleted(false)} className="ios-circle-btn">
                <X className="w-4 h-4" />
              </button>
              <h3 className="text-[16px] font-bold text-[#111827]">Kupione produkty</h3>
              <div className="w-9" />
            </div>

            <div className="ios-card rounded-[22px] p-4 flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-[#3B6EF6] text-white flex items-center justify-center">
                <Check className="w-5 h-5 stroke-[2.5]" />
              </div>
              <div>
                <p className="text-sm font-bold text-[#111827]">
                  {pluralPl(checked.length, 'produkt', 'produkty', 'produktów')} w koszyku
                </p>
                <p className="text-xs text-[#6B7280]">Kliknij ikonę powrotu, aby dodać produkt ponownie.</p>
              </div>
            </div>

            <div className="space-y-2">
              {checked.map((item) => (
                <div key={item.id} className="ios-card rounded-[16px] px-3.5 py-2.5 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-[#111827]">{item.name}</p>
                    <p className="text-[11px] text-[#9CA3AF]">
                      {item.quantity} {item.unit} • {item.category}
                    </p>
                  </div>
                  <button
                    onClick={() => handleToggle(item)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EBF2FF] text-[#3B6EF6] text-xs font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> Ponownie
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
