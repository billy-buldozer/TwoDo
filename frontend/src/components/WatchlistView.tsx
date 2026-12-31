import { useMemo, useState, type FormEvent } from 'react';
import { Check, Clapperboard, Film, MoreHorizontal, Play, Shuffle, Star, Trash2, Tv, X } from 'lucide-react';
import { watchlistApi } from '../lib/api';
import { pluralPl } from '../lib/pastels';
import type { MediaType, Visibility, WatchItem, WatchStatus } from '../types';
import { BottomSearchFab, ProgressRing, SpinWheelModal, ViewHeader } from './PlanawayUI';

interface WatchlistViewProps {
  listId?: number;
  listTitle?: string;
  items: WatchItem[];
  onRefresh: () => void;
  onBack: () => void;
  onEditList?: () => void;
}

export function WatchlistView({ listId, listTitle, items, onRefresh, onBack, onEditList }: WatchlistViewProps) {
  const [filter, setFilter] = useState<'all' | 'watching' | 'movie' | 'tv' | 'up_next' | 'finished'>('all');
  const [search, setSearch] = useState('');
  const [showWheel, setShowWheel] = useState(false);

  // "Finished watching?" 5-Star Rating Modal (matches IMG_4311)
  const [ratingItem, setRatingItem] = useState<WatchItem | null>(null);
  const [stars, setStars] = useState<number>(4);

  // Create / Edit Modal
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<WatchItem | null>(null);
  const [title, setTitle] = useState('');
  const [mediaType, setMediaType] = useState<MediaType>('movie');
  const [genre, setGenre] = useState('Dramat');
  const [status, setStatus] = useState<WatchStatus>('up_next');
  const [totalSeasons, setTotalSeasons] = useState('1');
  const [visibility, setVisibility] = useState<Visibility>('shared');

  const moviesCount = items.filter((i) => i.media_type === 'movie').length;
  const tvCount = items.filter((i) => i.media_type === 'tv').length;
  const watchingCount = items.filter((i) => i.status === 'watching').length;

  const totalParts = items.reduce((acc, i) => acc + (i.media_type === 'tv' ? i.total_seasons : 1), 0);
  const watchedParts = items.reduce(
    (acc, i) => acc + (i.status === 'finished' ? (i.media_type === 'tv' ? i.total_seasons : 1) : i.watched_seasons.length),
    0,
  );
  const progressPct = totalParts ? Math.round((watchedParts / totalParts) * 100) : 0;

  const filtered = useMemo(() => {
    return items.filter((i) => {
      if (filter === 'watching' && i.status !== 'watching') return false;
      if (filter === 'movie' && i.media_type !== 'movie') return false;
      if (filter === 'tv' && i.media_type !== 'tv') return false;
      if (filter === 'up_next' && i.status !== 'up_next') return false;
      if (filter === 'finished' && i.status !== 'finished') return false;
      if (search.trim() && !i.title.toLowerCase().includes(search.trim().toLowerCase())) return false;
      return true;
    });
  }, [items, filter, search]);

  const wheelCandidates = items.filter((i) => i.status !== 'finished');

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setMediaType('movie');
    setGenre('Dramat');
    setStatus('up_next');
    setTotalSeasons('1');
    setVisibility('shared');
    setShowModal(true);
  };

  const openEdit = (item: WatchItem) => {
    setEditing(item);
    setTitle(item.title);
    setMediaType(item.media_type);
    setGenre(item.genre);
    setStatus(item.status);
    setTotalSeasons(String(item.total_seasons));
    setVisibility(item.visibility);
    setShowModal(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const payload = {
      title: title.trim(),
      media_type: mediaType,
      genre,
      status,
      total_seasons: mediaType === 'tv' ? Math.max(1, Number(totalSeasons) || 1) : 1,
      visibility,
      list_id: listId ?? null,
    };
    if (editing) {
      await watchlistApi.update(editing.id, payload);
    } else {
      await watchlistApi.create(payload);
    }
    setShowModal(false);
    onRefresh();
  };

  const toggleSeason = async (item: WatchItem, seasonNum: number) => {
    const exists = item.watched_seasons.includes(seasonNum);
    const nextSeasons = exists
      ? item.watched_seasons.filter((s) => s !== seasonNum)
      : [...item.watched_seasons, seasonNum].sort((a, b) => a - b);

    if (nextSeasons.length >= item.total_seasons) {
      await watchlistApi.update(item.id, { watched_seasons: nextSeasons, status: 'watching' });
      setRatingItem({ ...item, watched_seasons: nextSeasons });
      setStars(item.rating ?? 4);
    } else {
      await watchlistApi.update(item.id, {
        watched_seasons: nextSeasons,
        status: nextSeasons.length > 0 ? 'watching' : 'up_next',
      });
    }
    onRefresh();
  };

  const finishWithRating = async () => {
    if (!ratingItem) return;
    const allSeasons =
      ratingItem.media_type === 'tv'
        ? Array.from({ length: ratingItem.total_seasons }, (_, i) => i + 1)
        : [1];
    await watchlistApi.update(ratingItem.id, {
      status: 'finished',
      watched_seasons: allSeasons,
      rating: stars,
    });
    setRatingItem(null);
    onRefresh();
  };

  return (
    <div className="space-y-4 pb-20 animate-fade-up">
      <ViewHeader
        title={listTitle || 'Filmy i seriale'}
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

      {/* Planaway Watchlist Progress Summary Card (matches IMG_4311) */}
      <div className="ios-inset rounded-[24px] p-4 flex items-center gap-4">
        <ProgressRing value={progressPct} size={56} strokeWidth={5}>
          <Play className="w-5 h-5 fill-[#3B6EF6] text-[#3B6EF6] ml-0.5" />
        </ProgressRing>
        <div className="flex-1 min-w-0 space-y-1.5">
          <p className="text-[15px] font-bold text-[#111827]">
            {pluralPl(watchingCount, 'tytuł', 'tytuły', 'tytułów')} w trakcie
          </p>
          <p className="text-xs text-[#6B7280]">
            {watchedParts} z {totalParts} śledzonych części obejrzane.
          </p>
          <div className="h-1.5 rounded-full bg-[#E5EAF4] overflow-hidden">
            <div className="h-full rounded-full bg-[#3B6EF6]" style={{ width: `${progressPct}%` }} />
          </div>
          <div className="flex items-center gap-3 text-[11px] font-semibold text-[#6B7280] pt-0.5">
            <span>🎞 {pluralPl(moviesCount, 'Film', 'Filmy', 'Filmów')}</span>
            <span>📺 {pluralPl(tvCount, 'Serial', 'Seriale', 'Seriali')}</span>
            <span className="text-[#3B6EF6]">▶ {watchingCount} Oglądam</span>
          </div>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {([
          ['all', 'Wszystkie'],
          ['watching', 'Oglądam'],
          ['movie', 'Filmy'],
          ['tv', 'Seriale'],
          ['up_next', 'Na później'],
          ['finished', 'Obejrzane'],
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
            {label} {filter === key && '✓'}
          </button>
        ))}
      </div>

      {/* Watchlist Cards (matches IMG_4311) */}
      <div className="space-y-2.5">
        {filtered.length === 0 ? (
          <div className="ios-card rounded-[22px] p-8 text-center space-y-1.5">
            <Clapperboard className="w-8 h-8 text-[#3B6EF6]/50 mx-auto" />
            <p className="text-sm font-semibold text-[#374151]">Brak tytułów na liście</p>
            <p className="text-xs text-[#9CA3AF]">Dodaj filmy lub seriale na wspólny wieczór i zakręć kołem!</p>
          </div>
        ) : (
          filtered.map((item) => {
            const seasonPct =
              item.media_type === 'tv'
                ? Math.round((item.watched_seasons.length / Math.max(1, item.total_seasons)) * 100)
                : item.status === 'finished'
                  ? 100
                  : 0;

            return (
              <div key={item.id} className="ios-card rounded-[22px] p-3.5 space-y-3">
                <div className="flex items-center gap-3">
                  {/* Blue Square Poster Badge (NOW / FILM / TV) */}
                  <button
                    onClick={() => openEdit(item)}
                    className={`w-12 h-14 rounded-2xl flex flex-col items-center justify-center shrink-0 cursor-pointer ${
                      item.status === 'watching'
                        ? 'bg-[#3B6EF6] text-white shadow-sm'
                        : 'bg-[#EBF2FF] text-[#3B6EF6]'
                    }`}
                  >
                    {item.status === 'watching' ? (
                      <>
                        <Play className="w-4 h-4 fill-current" />
                        <span className="text-[9px] font-bold mt-0.5">NOW</span>
                      </>
                    ) : item.media_type === 'movie' ? (
                      <>
                        <Film className="w-4 h-4" />
                        <span className="text-[9px] font-bold mt-0.5">FILM</span>
                      </>
                    ) : (
                      <>
                        <Tv className="w-4 h-4" />
                        <span className="text-[9px] font-bold mt-0.5">TV</span>
                      </>
                    )}
                  </button>

                  <button onClick={() => openEdit(item)} className="flex-1 min-w-0 text-left cursor-pointer">
                    <p className="text-[15px] font-bold text-[#111827] truncate">{item.title}</p>
                    <p className="text-xs text-[#6B7280] mt-0.5">
                      {item.media_type === 'tv'
                        ? `SERIAL • ${item.watched_seasons.length} z ${item.total_seasons} sezonów`
                        : `FILM • ${item.status === 'finished' ? 'Obejrzany' : 'Gotowy do obejrzenia'}`}
                    </p>
                    {item.rating && (
                      <div className="flex items-center gap-0.5 mt-1">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            className={`w-3.5 h-3.5 ${
                              s <= item.rating! ? 'fill-[#3B6EF6] text-[#3B6EF6]' : 'text-[#D1D5DB]'
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </button>

                  <button
                    onClick={() => {
                      if (item.status === 'finished') {
                        watchlistApi.update(item.id, { status: 'up_next' }).then(onRefresh);
                      } else {
                        setRatingItem(item);
                        setStars(item.rating ?? 4);
                      }
                    }}
                    className={`w-7 h-7 rounded-full border-2 flex items-center justify-center shrink-0 cursor-pointer ${
                      item.status === 'finished'
                        ? 'bg-[#3B6EF6] border-[#3B6EF6] text-white'
                        : 'border-[#3B6EF6]/60 bg-white'
                    }`}
                    title="Oznacz jako obejrzane"
                  >
                    {item.status === 'finished' && <Check className="w-4 h-4 stroke-[3]" />}
                  </button>
                </div>

                {/* Season Progress Bar & Tappable Season Pills (✓ S1, ✓ S2, S3 — matches IMG_4311!) */}
                {item.media_type === 'tv' && (
                  <div className="space-y-2 pl-[60px]">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 rounded-full bg-[#E5EAF4] flex-1 overflow-hidden">
                        <div className="h-full rounded-full bg-[#3B6EF6]" style={{ width: `${seasonPct}%` }} />
                      </div>
                      <span className="text-[10px] font-semibold text-[#6B7280]">{seasonPct}%</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {Array.from({ length: Math.min(item.total_seasons, 12) }, (_, i) => i + 1).map((s) => {
                        const done = item.watched_seasons.includes(s);
                        return (
                          <button
                            key={s}
                            onClick={() => toggleSeason(item, s)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-all ${
                              done
                                ? 'bg-[#DCE8FD] text-[#2554D6] ring-1 ring-[#3B6EF6]/30'
                                : 'bg-[#F2F4F8] text-[#6B7280]'
                            }`}
                          >
                            {done ? `✓ S${s}` : `S${s}`}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <BottomSearchFab
        query={search}
        onQueryChange={setSearch}
        placeholder="Szukaj filmów i seriali..."
        onAdd={openCreate}
      />

      {/* FINISHED WATCHING? 5-STAR RATING MODAL (matches IMG_4311) */}
      {ratingItem && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-[30px] bg-white p-6 text-center space-y-4 shadow-2xl animate-fade-up">
            <div className="w-12 h-12 rounded-full bg-[#EBF2FF] text-2xl mx-auto flex items-center justify-center">
              🍿
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#111827]">Skończone oglądanie?</h3>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Oceń „{ratingItem.title}” lub zostaw bez oceny.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 py-1">
              {[1, 2, 3, 4, 5].map((s) => (
                <button key={s} onClick={() => setStars(s)} className="cursor-pointer active:scale-90 transition-transform">
                  <Star
                    className={`w-9 h-9 ${
                      s <= stars ? 'fill-[#3B6EF6] text-[#3B6EF6]' : 'text-[#3B6EF6]/40'
                    }`}
                  />
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                onClick={() => setRatingItem(null)}
                className="py-3 rounded-full bg-[#F2F4F8] text-[#111827] text-sm font-semibold cursor-pointer"
              >
                Anuluj
              </button>
              <button
                onClick={finishWithRating}
                className="py-3 rounded-full bg-[#3B6EF6] text-white text-sm font-semibold shadow-md cursor-pointer"
              >
                Zakończ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SPIN WHEEL: PICK WHAT TO WATCH (matches IMG_4314) */}
      {showWheel && (
        <SpinWheelModal
          title="Co obejrzymy?"
          subtitle={`Wasza lista • ${pluralPl(wheelCandidates.length, 'tytuł', 'tytuły', 'tytułów')}`}
          options={wheelCandidates.map((i) => ({
            id: i.id,
            label: i.title,
            subtitle: `${i.media_type === 'tv' ? 'Serial' : 'Film'} • ${i.genre}`,
          }))}
          resultPrefix="Następny seans"
          ctaLabel="Zacznij oglądać"
          icon={<Tv className="w-5 h-5" />}
          onSelect={async (opt) => {
            await watchlistApi.update(Number(opt.id), { status: 'watching' });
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
              <h3 className="text-[16px] font-bold text-[#111827]">Film lub serial</h3>
              <div className="flex items-center gap-2">
                {editing && (
                  <button
                    type="button"
                    onClick={async () => {
                      await watchlistApi.remove(editing.id);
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
              placeholder="Tytuł (np. Dune: Part Two, Severance)"
              required
              className="w-full px-4 py-3.5 rounded-[18px] bg-white border border-[#DCE8FD] text-[15px] font-semibold"
            />

            <div className="ios-card rounded-[20px] p-3.5 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMediaType('movie')}
                  className={`py-2.5 rounded-full text-xs font-semibold cursor-pointer ${
                    mediaType === 'movie' ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-[#F4F6FA] text-[#6B7280]'
                  }`}
                >
                  🎞 Film
                </button>
                <button
                  type="button"
                  onClick={() => setMediaType('tv')}
                  className={`py-2.5 rounded-full text-xs font-semibold cursor-pointer ${
                    mediaType === 'tv' ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-[#F4F6FA] text-[#6B7280]'
                  }`}
                >
                  📺 Serial
                </button>
              </div>

              {mediaType === 'tv' && (
                <div className="flex items-center justify-between bg-[#F6F7FB] rounded-xl px-3 py-2">
                  <span className="text-xs font-semibold text-[#6B7280]">Liczba sezonów</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    step="1"
                    min="1"
                    max="40"
                    value={totalSeasons}
                    onChange={(e) => setTotalSeasons(e.target.value)}
                    className="w-20 px-2 py-1 rounded-lg bg-white text-center text-sm font-bold"
                  />
                </div>
              )}

              <input
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                placeholder="Gatunek (np. Sci-Fi, Komedia, Animacja)"
                className="w-full px-3 py-2 rounded-xl bg-[#F6F7FB] text-xs font-medium"
              />
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
