import { useMemo, useState, type FormEvent } from 'react';
import { BookOpen, Bookmark, Check, MoreHorizontal, Pause, Shuffle, Trash2, X } from 'lucide-react';
import { booksApi } from '../lib/api';
import { pluralPl } from '../lib/pastels';
import type { BookItem, BookStatus, Visibility } from '../types';
import { BottomSearchFab, SpinWheelModal, ViewHeader } from './PlanawayUI';

interface BooksViewProps {
  listId?: number;
  listTitle?: string;
  books: BookItem[];
  onRefresh: () => void;
  onBack: () => void;
  onEditList?: () => void;
}

const GENRES = ['Literatura piękna', 'Sci-Fi', 'Fantastyka', 'Romans', 'Kryminał', 'Historia', 'Rozwój', 'Inne'];
const SPINE_COLORS: Record<string, { bg: string; text: string }> = {
  pink: { bg: '#E8A5B2', text: '#2A181D' },
  ice: { bg: '#DCE7FA', text: '#1E3A5F' },
  blue: { bg: '#3B6EF6', text: '#FFFFFF' },
  teal: { bg: '#7FB4A8', text: '#142E28' },
  amber: { bg: '#D6A468', text: '#2A1D0E' },
  rose: { bg: '#D27D84', text: '#FFFFFF' },
  lavender: { bg: '#BCA4DF', text: '#241835' },
  sky: { bg: '#A5C7E8', text: '#162C42' },
  sage: { bg: '#A9CFA0', text: '#1B3318' },
  yellow: { bg: '#ECD78B', text: '#31280D' },
};
const SPINE_KEYS = Object.keys(SPINE_COLORS);

const STATUS_LABELS: Record<BookStatus, string> = {
  to_read: 'Do przeczytania',
  reading: 'Czytam',
  finished: 'Przeczytane',
  on_hold: 'Wstrzymane',
};

export function BooksView({ listId, listTitle, books, onRefresh, onBack, onEditList }: BooksViewProps) {
  const [filter, setFilter] = useState<'all' | BookStatus>('all');
  const [search, setSearch] = useState('');
  const [showWheel, setShowWheel] = useState(false);

  // Create / Edit modal
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<BookItem | null>(null);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [genre, setGenre] = useState('Literatura piękna');
  const [status, setStatus] = useState<BookStatus>('to_read');
  const [spineColor, setSpineColor] = useState('blue');
  const [visibility, setVisibility] = useState<Visibility>('shared');
  const [link, setLink] = useState('');

  const filtered = useMemo(() => {
    return books.filter((b) => {
      if (filter !== 'all' && b.status !== filter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (!b.title.toLowerCase().includes(q) && !b.author.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [books, filter, search]);

  // Split into wooden shelf rows of 7 books
  const shelves = useMemo(() => {
    const rows: BookItem[][] = [];
    for (let i = 0; i < filtered.length; i += 7) {
      rows.push(filtered.slice(i, i + 7));
    }
    return rows;
  }, [filtered]);

  const readingCount = books.filter((b) => b.status === 'reading').length;
  const finishedCount = books.filter((b) => b.status === 'finished').length;
  const onHoldCount = books.filter((b) => b.status === 'on_hold').length;
  const toReadBooks = books.filter((b) => b.status === 'to_read');

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setAuthor('');
    setGenre('Literatura piękna');
    setStatus('to_read');
    setSpineColor(SPINE_KEYS[books.length % SPINE_KEYS.length]);
    setVisibility('shared');
    setLink('');
    setShowModal(true);
  };

  const openEdit = (b: BookItem) => {
    setEditing(b);
    setTitle(b.title);
    setAuthor(b.author);
    setGenre(b.genre);
    setStatus(b.status);
    setSpineColor(b.spine_color);
    setVisibility(b.visibility);
    setLink(b.links[0] ?? '');
    setShowModal(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const payload = {
      title: title.trim(),
      author: author.trim(),
      genre,
      status,
      spine_color: spineColor,
      visibility,
      links: link.trim() ? [link.trim()] : [],
      list_id: listId ?? null,
    };
    if (editing) {
      await booksApi.update(editing.id, payload);
    } else {
      await booksApi.create(payload);
    }
    setShowModal(false);
    onRefresh();
  };

  return (
    <div className="space-y-4 pb-20 animate-fade-up">
      <ViewHeader
        title={listTitle || 'Książki'}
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

      {/* "Your Library" Planaway Summary Card (matches IMG_4315) */}
      <div className="ios-inset rounded-[24px] p-4 space-y-3">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#111827]">Wasza Biblioteczka</h2>
            <p className="text-xs text-[#6B7280]">{pluralPl(books.length, 'książka', 'książki', 'książek')} na półkach</p>
          </div>
          <span className="text-3xl font-extrabold text-[#3B6EF6] leading-none">{books.length}</span>
        </div>

        <div className="h-1.5 rounded-full bg-[#E5EAF4] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#3B6EF6]"
            style={{ width: `${books.length ? Math.round((finishedCount / books.length) * 100) : 0}%` }}
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="bg-white rounded-2xl px-3 py-2 text-center border border-slate-100">
            <p className="text-sm font-bold text-[#111827]">{readingCount}</p>
            <p className="text-[10px] font-medium text-[#6B7280]">Czytam</p>
          </div>
          <div className="bg-white rounded-2xl px-3 py-2 text-center border border-slate-100">
            <p className="text-sm font-bold text-[#3B6EF6]">✓ {finishedCount}</p>
            <p className="text-[10px] font-medium text-[#6B7280]">Przeczytane</p>
          </div>
          <div className="bg-white rounded-2xl px-3 py-2 text-center border border-slate-100">
            <p className="text-sm font-bold text-[#111827]">‖ {onHoldCount}</p>
            <p className="text-[10px] font-medium text-[#6B7280]">Wstrzymane</p>
          </div>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {([
          ['all', 'Wszystkie'],
          ['reading', 'Czytam'],
          ['finished', 'Przeczytane'],
          ['on_hold', 'Wstrzymane'],
          ['to_read', 'Do przeczytania'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              filter === key
                ? 'bg-[#DCE8FD] text-[#2554D6]'
                : 'bg-white text-[#6B7280] border border-slate-200/70'
            }`}
          >
            {label} {filter === key && '✓'}
          </button>
        ))}
      </div>

      {/* VISUAL WOODEN BOOKSHELVES WITH COLORFUL SPINES (matches IMG_4315) */}
      {shelves.length === 0 ? (
        <div className="ios-card rounded-[24px] p-8 text-center space-y-2">
          <BookOpen className="w-8 h-8 text-[#3B6EF6]/50 mx-auto" />
          <p className="text-sm font-semibold text-[#374151]">Półka jest jeszcze pusta</p>
          <p className="text-xs text-[#9CA3AF]">Dodaj książki przyciskiem +, a ustawią się grzbietami na drewnianych półkach!</p>
        </div>
      ) : (
        <div className="space-y-6 pt-2">
          {shelves.map((row, rowIdx) => (
            <div key={rowIdx} className="px-1">
              <div className="flex items-end justify-start gap-1.5 px-2 min-h-[146px]">
                {row.map((book, bIdx) => {
                  const palette = SPINE_COLORS[book.spine_color] ?? SPINE_COLORS.blue;
                  const heights = [128, 138, 132, 142, 126, 136, 130];
                  const tilts = [0, 3, 0, -2.5, 0, 2, -2];
                  const h = heights[(rowIdx * 7 + bIdx) % heights.length];
                  const tilt = tilts[(rowIdx * 7 + bIdx) % tilts.length];

                  return (
                    <button
                      key={book.id}
                      onClick={() => openEdit(book)}
                      style={{
                        height: `${h}px`,
                        backgroundColor: palette.bg,
                        color: palette.text,
                        transform: `rotate(${tilt}deg)`,
                      }}
                      className="w-[44px] rounded-t-[8px] rounded-b-[3px] shadow-md flex flex-col items-center justify-between py-2 px-1 shrink-0 origin-bottom hover:-translate-y-1.5 transition-transform cursor-pointer relative border border-black/5"
                      title={`${book.title} — ${book.author}`}
                    >
                      {/* Status badge circle at top of spine */}
                      <span className="w-5 h-5 rounded-full bg-white/90 text-[#3B6EF6] flex items-center justify-center shadow-xs shrink-0">
                        {book.status === 'finished' ? (
                          <Check className="w-3 h-3 stroke-[3]" />
                        ) : book.status === 'reading' ? (
                          <BookOpen className="w-2.5 h-2.5" />
                        ) : book.status === 'on_hold' ? (
                          <Pause className="w-2.5 h-2.5" />
                        ) : (
                          <Bookmark className="w-2.5 h-2.5" />
                        )}
                      </span>

                      {/* Vertical Spine Title */}
                      <span
                        className="text-[10px] font-bold leading-tight tracking-tight overflow-hidden text-ellipsis whitespace-nowrap max-h-[96px]"
                        style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                      >
                        {book.title}
                      </span>
                    </button>
                  );
                })}
              </div>
              {/* Wooden Shelf Plank */}
              <div className="bookshelf-plank w-full mt-0.5" />
            </div>
          ))}
        </div>
      )}

      <BottomSearchFab
        query={search}
        onQueryChange={setSearch}
        placeholder="Szukaj książek..."
        onAdd={openCreate}
      />

      {/* SPIN WHEEL: PICK MY NEXT READ (matches IMG_4318) */}
      {showWheel && (
        <SpinWheelModal
          title="Wybierz kolejną książkę"
          subtitle={`Półka Do przeczytania • ${pluralPl(toReadBooks.length || books.length, 'książka', 'książki', 'książek')}`}
          options={(toReadBooks.length > 0 ? toReadBooks : books).map((b) => ({
            id: b.id,
            label: b.title,
            subtitle: b.author || b.genre,
          }))}
          resultPrefix="Twoja kolejna lektura"
          ctaLabel="Zacznij czytać"
          icon={<BookOpen className="w-5 h-5" />}
          onSelect={async (opt) => {
            await booksApi.update(Number(opt.id), { status: 'reading' });
            setShowWheel(false);
            onRefresh();
          }}
          onClose={() => setShowWheel(false)}
        />
      )}

      {/* BOOK INFO MODAL (matches IMG_4315 right pane) */}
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
              <h3 className="text-[16px] font-bold text-[#111827]">Książka</h3>
              <div className="flex items-center gap-2">
                {editing && (
                  <button
                    type="button"
                    onClick={async () => {
                      await booksApi.remove(editing.id);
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
              placeholder="Tytuł książki (np. Hobbit)"
              required
              className="w-full px-4 py-3 rounded-[18px] bg-white border border-[#DCE8FD] text-[15px] font-semibold"
            />
            <input
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="Autor (np. J.R.R. Tolkien)"
              className="w-full px-4 py-2.5 rounded-[18px] bg-white border border-slate-200/70 text-sm"
            />

            {/* Genre pills */}
            <div className="ios-card rounded-[20px] p-3.5 space-y-2">
              <p className="text-xs font-semibold text-[#6B7280]">Gatunek</p>
              <div className="flex flex-wrap gap-1.5">
                {GENRES.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGenre(g)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                      genre === g ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-[#F4F6FA] text-[#374151]'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            {/* Reading Status */}
            <div className="ios-card rounded-[20px] p-3.5 space-y-2">
              <p className="text-xs font-semibold text-[#6B7280]">Status czytania</p>
              <div className="grid grid-cols-2 gap-2">
                {(['to_read', 'reading', 'finished', 'on_hold'] as BookStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatus(st)}
                    className={`py-2 rounded-full text-xs font-semibold cursor-pointer ${
                      status === st ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-[#F4F6FA] text-[#374151]'
                    }`}
                  >
                    {STATUS_LABELS[st]}
                  </button>
                ))}
              </div>
            </div>

            {/* Spine Color */}
            <div className="ios-card rounded-[20px] p-3.5 space-y-2">
              <p className="text-xs font-semibold text-[#6B7280]">Kolor grzbietu na półce</p>
              <div className="flex flex-wrap gap-2">
                {SPINE_KEYS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setSpineColor(k)}
                    style={{ backgroundColor: SPINE_COLORS[k].bg }}
                    className={`w-7 h-7 rounded-full cursor-pointer transition-transform ${
                      spineColor === k ? 'ring-2 ring-offset-2 ring-[#3B6EF6] scale-110' : ''
                    }`}
                  />
                ))}
              </div>
            </div>

            <input
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="Link (LubimyCzytać / sklep, opcjonalnie)"
              className="w-full px-4 py-2.5 rounded-[18px] bg-white border border-slate-200/70 text-xs"
            />
          </form>
        </div>
      )}
    </div>
  );
}
