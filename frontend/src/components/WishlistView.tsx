import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Check, ExternalLink, Gift, History, Hourglass, ImagePlus, LayoutGrid, List, MoreHorizontal, Trash2, X } from 'lucide-react';
import { wishlistApi } from '../lib/api';
import { pluralPl } from '../lib/pastels';
import type { User, Visibility, WishlistItem } from '../types';
import { BottomSearchFab, ViewHeader } from './PlanawayUI';

interface WishlistViewProps {
  listId?: number;
  listTitle?: string;
  items: WishlistItem[];
  user: User;
  partner: User | null;
  onRefresh: () => void;
  onBack: () => void;
  onEditList?: () => void;
}

const CURRENCIES = ['zł', '$', '€', '£'];

export function WishlistView({ listId, listTitle, items, user, partner, onRefresh, onBack, onEditList }: WishlistViewProps) {
  const [viewMode, setViewMode] = useState<'gallery' | 'list'>('gallery');
  const [ownerFilter, setOwnerFilter] = useState<'all' | 'mine' | 'partner'>('all');
  const [search, setSearch] = useState('');
  const [showHistory, setShowHistory] = useState(false);

  // Create / Edit modal (matches IMG_4307)
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<WishlistItem | null>(null);
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState('zł');
  const [photoUrl, setPhotoUrl] = useState('');
  const [link, setLink] = useState('');
  const [waitDays, setWaitDays] = useState('0');
  const [visibility, setVisibility] = useState<Visibility>('shared');

  const activeItems = useMemo(() => {
    return items.filter((i) => {
      if (i.completed) return false;
      if (ownerFilter === 'mine' && i.owner_id !== user.id) return false;
      if (ownerFilter === 'partner' && i.owner_id === user.id) return false;
      if (search.trim() && !i.title.toLowerCase().includes(search.trim().toLowerCase())) return false;
      return true;
    });
  }, [items, ownerFilter, user.id, search]);

  const completedItems = items.filter((i) => i.completed);

  const spentSummary = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const item of completedItems) {
      if (item.price) {
        totals[item.currency] = (totals[item.currency] ?? 0) + item.price;
      }
    }
    return Object.entries(totals);
  }, [completedItems]);

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setPrice('');
    setCurrency('zł');
    setPhotoUrl('');
    setLink('');
    setWaitDays('0');
    setVisibility('shared');
    setShowModal(true);
  };

  const openEdit = (item: WishlistItem) => {
    setEditing(item);
    setTitle(item.title);
    setPrice(item.price !== null ? String(item.price) : '');
    setCurrency(item.currency);
    setPhotoUrl(item.photo_url ?? '');
    setLink(item.link ?? '');
    setWaitDays(String(item.wait_days));
    setVisibility(item.visibility);
    setShowModal(true);
  };

  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPhotoUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const payload = {
      title: title.trim(),
      price: price ? Number(price.replace(',', '.')) || null : null,
      currency,
      photo_url: photoUrl.trim() || null,
      link: link.trim() || null,
      wait_days: Math.max(0, Number(waitDays) || 0),
      visibility,
      list_id: listId ?? null,
    };
    if (editing) {
      await wishlistApi.update(editing.id, payload);
    } else {
      await wishlistApi.create(payload);
    }
    setShowModal(false);
    onRefresh();
  };

  const getWaitStatus = (item: WishlistItem) => {
    if (!item.wait_days) return null;
    const daysPassed = Math.floor((Date.now() - new Date(item.created_at).getTime()) / 86400000);
    const remaining = item.wait_days - daysPassed;
    return remaining <= 0 ? { ready: true, label: '✓ Gotowe' } : { ready: false, label: `⏳ Jeszcze ${remaining}d` };
  };

  return (
    <div className="space-y-4 pb-20 animate-fade-up">
      <ViewHeader
        title={listTitle || 'Lista życzeń'}
        onBack={onBack}
        right={
          <>
            <button
              onClick={() => setViewMode((m) => (m === 'gallery' ? 'list' : 'gallery'))}
              className="ios-circle-btn"
              title="Przełącz widok galerii"
            >
              {viewMode === 'gallery' ? <List className="w-4 h-4" /> : <LayoutGrid className="w-4 h-4" />}
            </button>
            <button onClick={() => setShowHistory(true)} className="ios-circle-btn" title="Historia zakupów">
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

      {/* Owner Switcher Pills (My Wishlist / Partner's Wishlist for secret gift reservations!) */}
      <div className="flex items-center gap-1.5">
        {([
          ['all', 'Wszystkie'],
          ['mine', `${user.avatar_emoji} Moje`],
          ['partner', `${partner?.avatar_emoji ?? '💕'} ${partner?.display_name ?? 'Partner'}`],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setOwnerFilter(key)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
              ownerFilter === key
                ? 'bg-[#DCE8FD] text-[#2554D6]'
                : 'bg-white text-[#6B7280] border border-slate-200/70'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Gallery or List View */}
      {activeItems.length === 0 ? (
        <div className="ios-card rounded-[24px] p-8 text-center space-y-1.5">
          <Gift className="w-8 h-8 text-[#3B6EF6]/50 mx-auto" />
          <p className="text-sm font-semibold text-[#374151]">Brak życzeń na liście</p>
          <p className="text-xs text-[#9CA3AF]">
            Dodaj wymarzone prezenty ze zdjęciem, ceną i linkiem. Druga osoba może je tajnie zarezerwować!
          </p>
        </div>
      ) : viewMode === 'gallery' ? (
        <div className="grid grid-cols-2 gap-3">
          {activeItems.map((item) => {
            const wait = getWaitStatus(item);
            const isPartnerItem = item.owner_id !== user.id;
            return (
              <div key={item.id} className="ios-card rounded-[22px] overflow-hidden flex flex-col">
                <button onClick={() => openEdit(item)} className="relative aspect-[4/3] bg-[#F2F4F8] w-full cursor-pointer">
                  {item.photo_url ? (
                    <img src={item.photo_url} alt={item.title} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-3xl">🎁</div>
                  )}
                  {wait && (
                    <span
                      className={`absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        wait.ready ? 'bg-emerald-100 text-emerald-700' : 'bg-white/90 text-[#3B6EF6]'
                      }`}
                    >
                      {wait.label}
                    </span>
                  )}
                </button>
                <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                  <div>
                    <p className="text-sm font-bold text-[#111827] line-clamp-2 leading-snug">{item.title}</p>
                    {item.price !== null && (
                      <p className="text-xs font-bold text-[#3B6EF6] mt-0.5">
                        {item.price} {item.currency}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-1.5 pt-1">
                    {isPartnerItem ? (
                      <button
                        onClick={() => wishlistApi.toggleReserve(item.id).then(onRefresh)}
                        className={`flex-1 py-1.5 rounded-full text-[11px] font-semibold cursor-pointer ${
                          item.reserved_by_me
                            ? 'bg-[#3B6EF6] text-white'
                            : 'bg-[#EBF2FF] text-[#3B6EF6]'
                        }`}
                      >
                        {item.reserved_by_me ? '🤫 Zarezerwowane!' : '🤫 Rezerwuj tajnie'}
                      </button>
                    ) : (
                      <button
                        onClick={() => wishlistApi.update(item.id, { completed: true }).then(onRefresh)}
                        className="flex-1 py-1.5 rounded-full bg-[#F2F4F8] text-[#374151] text-[11px] font-semibold cursor-pointer"
                      >
                        ✓ Kupione
                      </button>
                    )}
                    {item.link && (
                      <a
                        href={item.link}
                        target="_blank"
                        rel="noreferrer"
                        className="w-7 h-7 rounded-full bg-[#F2F4F8] text-[#3B6EF6] flex items-center justify-center shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2">
          {activeItems.map((item) => {
            const isPartnerItem = item.owner_id !== user.id;
            return (
              <div key={item.id} className="ios-card rounded-[18px] p-3 flex items-center gap-3">
                <button
                  onClick={() => openEdit(item)}
                  className="w-12 h-12 rounded-2xl bg-[#F2F4F8] overflow-hidden shrink-0 flex items-center justify-center cursor-pointer"
                >
                  {item.photo_url ? (
                    <img src={item.photo_url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <span>🎁</span>
                  )}
                </button>
                <button onClick={() => openEdit(item)} className="flex-1 min-w-0 text-left cursor-pointer">
                  <p className="text-sm font-bold text-[#111827] truncate">{item.title}</p>
                  {item.price !== null && (
                    <p className="text-xs font-semibold text-[#3B6EF6]">
                      {item.price} {item.currency}
                    </p>
                  )}
                </button>
                {isPartnerItem ? (
                  <button
                    onClick={() => wishlistApi.toggleReserve(item.id).then(onRefresh)}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-semibold cursor-pointer ${
                      item.reserved_by_me ? 'bg-[#3B6EF6] text-white' : 'bg-[#EBF2FF] text-[#3B6EF6]'
                    }`}
                  >
                    {item.reserved_by_me ? '🤫 Masz to!' : '🤫 Rezerwuj'}
                  </button>
                ) : (
                  <button
                    onClick={() => wishlistApi.update(item.id, { completed: true }).then(onRefresh)}
                    className="w-7 h-7 rounded-full border-2 border-[#3B6EF6]/60 flex items-center justify-center cursor-pointer"
                  />
                )}
              </div>
            );
          })}
        </div>
      )}

      <BottomSearchFab
        query={search}
        onQueryChange={setSearch}
        placeholder="Szukaj na liście życzeń..."
        onAdd={openCreate}
      />

      {/* ITEM INFO MODAL (matches IMG_4307) */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={handleSave}
            className="w-full max-w-md rounded-[30px] bg-[#F6F7FB] p-4 space-y-3.5 shadow-2xl max-h-[88dvh] overflow-y-auto animate-fade-up"
          >
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => setShowModal(false)} className="ios-circle-btn">
                <X className="w-4 h-4" />
              </button>
              <h3 className="text-[16px] font-bold text-[#111827]">Życzenie</h3>
              <div className="flex items-center gap-2">
                {editing && (
                  <button
                    type="button"
                    onClick={async () => {
                      await wishlistApi.remove(editing.id);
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
                  className="w-9 h-9 rounded-full bg-[#3B6EF6] text-white flex items-center justify-center shadow-md cursor-pointer"
                >
                  <Check className="w-4 h-4 stroke-[2.5]" />
                </button>
              </div>
            </div>

            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Np. Buty do biegania, Słuchawki..."
              required
              className="w-full px-4 py-3.5 rounded-[18px] bg-white border border-[#DCE8FD] text-[15px] font-semibold"
            />

            {/* Price & Currency Chips (matches IMG_4307) */}
            <div className="ios-card rounded-[20px] p-3.5 space-y-2.5">
              <p className="text-xs font-semibold text-[#6B7280]">Cena i waluta</p>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="120"
                className="w-full px-4 py-2.5 rounded-full bg-[#F6F7FB] text-center text-base font-bold text-[#111827]"
              />
              <div className="grid grid-cols-4 gap-2">
                {CURRENCIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCurrency(c)}
                    className={`py-2 rounded-full text-xs font-semibold cursor-pointer ${
                      currency === c
                        ? 'bg-[#DCE8FD] text-[#2554D6] ring-1 ring-[#3B6EF6]/30'
                        : 'bg-[#F4F6FA] text-[#374151]'
                    }`}
                  >
                    {c} {currency === c && '✓'}
                  </button>
                ))}
              </div>
            </div>

            {/* Photo Card */}
            <div className="ios-card rounded-[20px] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#6B7280]">Zdjęcie</p>
                <label className="text-xs font-semibold text-[#3B6EF6] inline-flex items-center gap-1 cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5" /> Wybierz z galerii
                  <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                </label>
              </div>
              {photoUrl && (
                <img src={photoUrl} alt="Podgląd" className="w-full h-36 object-cover rounded-2xl" />
              )}
              <input
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="Link do sklepu (https://...)"
                className="w-full px-3 py-2 rounded-xl bg-[#F6F7FB] text-xs"
              />
            </div>

            {/* Wait Before You Buy */}
            <div className="ios-card rounded-[20px] p-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Hourglass className="w-4 h-4 text-[#3B6EF6]" />
                <div>
                  <p className="text-xs font-semibold text-[#111827]">Odczekaj przed zakupem</p>
                  <p className="text-[10px] text-[#6B7280]">Liczba dni na przemyślenie (0 = brak)</p>
                </div>
              </div>
              <input
                type="number"
                inputMode="numeric"
                step="1"
                min="0"
                max="365"
                value={waitDays}
                onChange={(e) => setWaitDays(e.target.value)}
                className="w-16 px-2 py-1.5 rounded-xl bg-[#F6F7FB] text-center text-xs font-bold"
              />
            </div>
          </form>
        </div>
      )}

      {/* PURCHASE HISTORY MODAL (matches IMG_4308) */}
      {showHistory && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
          <div className="w-full max-w-md rounded-[30px] bg-[#F6F7FB] p-4 space-y-4 shadow-2xl max-h-[82dvh] overflow-y-auto animate-fade-up">
            <div className="flex items-center justify-between">
              <button onClick={() => setShowHistory(false)} className="ios-circle-btn">
                <X className="w-4 h-4" />
              </button>
              <h3 className="text-[16px] font-bold text-[#111827]">Spełnione życzenia</h3>
              <div className="w-9" />
            </div>

            <div className="ios-card rounded-[24px] p-4 flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-full bg-[#3B6EF6] text-white flex items-center justify-center">
                <Check className="w-6 h-6 stroke-[2.5]" />
              </div>
              <div>
                <p className="text-base font-bold text-[#111827]">
                  {pluralPl(completedItems.length, 'spełnione życzenie', 'spełnione życzenia', 'spełnionych życzeń')}
                </p>
                {spentSummary.length > 0 && (
                  <p className="text-xs font-semibold text-[#3B6EF6]">
                    Wydano: {spentSummary.map(([cur, sum]) => `${sum.toFixed(0)} ${cur}`).join(' • ')}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              {completedItems.map((item) => (
                <div key={item.id} className="ios-card rounded-[16px] px-3.5 py-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#DCE8FD] text-[#3B6EF6] flex items-center justify-center">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                    <span className="text-sm font-medium text-[#111827]">{item.title}</span>
                  </div>
                  {item.price !== null && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#F2F4F8] text-xs font-semibold text-[#374151]">
                      {item.price} {item.currency}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
