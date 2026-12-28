import { useMemo, useState, type FormEvent } from 'react';
import { Check, CheckSquare, MoreHorizontal, Pin, Trash2, X } from 'lucide-react';
import { notesApi } from '../lib/api';
import { toLocalDateISO } from '../lib/pastels';
import type { NoteItem, Visibility } from '../types';
import { BottomSearchFab, ViewHeader } from './PlanawayUI';

interface NotesViewProps {
  listId?: number;
  listTitle?: string;
  notes: NoteItem[];
  onRefresh: () => void;
  onBack: () => void;
  onEditList?: () => void;
}

export function NotesView({ listId, listTitle, notes, onRefresh, onBack, onEditList }: NotesViewProps) {
  const [search, setSearch] = useState('');
  const [activeNote, setActiveNote] = useState<NoteItem | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [pinned, setPinned] = useState(false);
  const [visibility, setVisibility] = useState<Visibility>('shared');

  const todayISO = toLocalDateISO();
  const yesterdayISO = toLocalDateISO(new Date(Date.now() - 86400000));

  const filtered = useMemo(() => {
    if (!search.trim()) return notes;
    const q = search.trim().toLowerCase();
    return notes.filter((n) => n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q));
  }, [notes, search]);

  const groups = useMemo(() => {
    const pinnedList: NoteItem[] = [];
    const todayList: NoteItem[] = [];
    const yesterdayList: NoteItem[] = [];
    const earlierList: NoteItem[] = [];

    for (const n of filtered) {
      if (n.pinned) {
        pinnedList.push(n);
        continue;
      }
      const d = toLocalDateISO(new Date(n.updated_at));
      if (d === todayISO) todayList.push(n);
      else if (d === yesterdayISO) yesterdayList.push(n);
      else earlierList.push(n);
    }
    return [
      { label: 'Przypięte', items: pinnedList, isPinned: true },
      { label: 'Dziś', items: todayList, isPinned: false },
      { label: 'Wczoraj', items: yesterdayList, isPinned: false },
      { label: 'Wcześniejsze', items: earlierList, isPinned: false },
    ].filter((g) => g.items.length > 0);
  }, [filtered, todayISO, yesterdayISO]);

  const openCreate = () => {
    setActiveNote(null);
    setTitle('');
    setContent('');
    setPinned(false);
    setVisibility('shared');
    setIsCreating(true);
  };

  const openEdit = (n: NoteItem) => {
    setActiveNote(n);
    setTitle(n.title);
    setContent(n.content);
    setPinned(n.pinned);
    setVisibility(n.visibility);
    setIsCreating(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (activeNote) {
      await notesApi.update(activeNote.id, { title: title.trim(), content, pinned, visibility });
    } else {
      await notesApi.create({ title: title.trim(), content, pinned, visibility, list_id: listId ?? null });
    }
    setIsCreating(false);
    onRefresh();
  };

  const toggleChecklistLine = (lineIdx: number) => {
    const lines = content.split('\n');
    const line = lines[lineIdx];
    if (line.startsWith('- [ ] ')) lines[lineIdx] = line.replace('- [ ] ', '- [x] ');
    else if (line.startsWith('- [x] ')) lines[lineIdx] = line.replace('- [x] ', '- [ ] ');
    setContent(lines.join('\n'));
  };

  const insertCheckbox = () => {
    setContent((prev) => (prev ? `${prev}\n- [ ] ` : '- [ ] '));
  };

  // Interactive checklist preview lines in editor
  const checklistLines = content
    .split('\n')
    .map((line, idx) => ({ line, idx }))
    .filter(({ line }) => line.startsWith('- [ ] ') || line.startsWith('- [x] '));

  return (
    <div className="space-y-4 pb-20 animate-fade-up">
      <ViewHeader
        title={listTitle || 'Notatki'}
        onBack={onBack}
        right={
          onEditList ? (
            <button onClick={onEditList} className="ios-circle-btn" title="Ustawienia listy">
              <MoreHorizontal className="w-5 h-5" />
            </button>
          ) : undefined
        }
      />

      {groups.length === 0 ? (
        <div className="ios-card rounded-[24px] p-8 text-center space-y-1.5">
          <p className="text-sm font-semibold text-[#374151]">Brak notatek</p>
          <p className="text-xs text-[#9CA3AF]">Zapisuj pomysły na wyjazdy, przepisy i checklisty pakowania.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((grp) => (
            <div key={grp.label} className="space-y-2">
              <p className="text-xs font-semibold text-[#6B7280] px-1 flex items-center gap-1.5">
                {grp.isPinned && <Pin className="w-3 h-3 text-[#3B6EF6]" />}
                <span>{grp.label}</span>
                <span className="text-[#9CA3AF]">{grp.items.length}</span>
              </p>
              <div className="space-y-2">
                {grp.items.map((n) => (
                  <button
                    key={n.id}
                    onClick={() => openEdit(n)}
                    className="w-full ios-card rounded-[20px] p-3.5 text-left flex items-center justify-between gap-3 hover:border-[#C5DAFC] transition-colors cursor-pointer"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <p className="text-[15px] font-bold text-[#111827] truncate">{n.title}</p>
                        <span className="text-[11px]">{n.visibility === 'shared' ? '💕' : '🔒'}</span>
                      </div>
                      <p className="text-xs text-[#6B7280] truncate">
                        {new Date(n.updated_at).toLocaleTimeString('pl-PL', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        • {n.content.replace(/- \[[ x]\] /g, '✓ ').replace(/\n/g, ' ') || 'Pusta notatka'}
                      </p>
                    </div>
                    {n.pinned && <Pin className="w-4 h-4 text-[#3B6EF6] shrink-0" />}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <BottomSearchFab
        query={search}
        onQueryChange={setSearch}
        placeholder="Szukaj notatek..."
        onAdd={openCreate}
      />

      {/* NOTE EDITOR MODAL (matches IMG_4288) */}
      {isCreating && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={handleSave}
            className="w-full max-w-md rounded-[30px] bg-white p-5 space-y-3.5 shadow-2xl max-h-[88dvh] overflow-y-auto animate-fade-up"
          >
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => setIsCreating(false)} className="ios-circle-btn">
                <X className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPinned((p) => !p)}
                  className={`ios-circle-btn ${pinned ? '!bg-[#DCE8FD]' : ''}`}
                  title="Przypnij"
                >
                  <Pin className="w-4 h-4" />
                </button>
                {activeNote && (
                  <button
                    type="button"
                    onClick={async () => {
                      await notesApi.remove(activeNote.id);
                      setIsCreating(false);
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
              placeholder="Tytuł notatki (np. Weekendowy wyjazd)"
              required
              className="w-full text-2xl font-bold text-[#111827] placeholder:text-[#CBD5E1] focus:outline-none"
            />

            {/* Quick toolbar */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={insertCheckbox}
                className="px-3 py-1.5 rounded-full bg-[#EBF2FF] text-[#3B6EF6] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <CheckSquare className="w-3.5 h-3.5" /> + Checklista
              </button>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setVisibility('shared')}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                    visibility === 'shared' ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-[#F4F6FA] text-[#6B7280]'
                  }`}
                >
                  💕 Wspólna
                </button>
                <button
                  type="button"
                  onClick={() => setVisibility('private')}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                    visibility === 'private' ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-[#F4F6FA] text-[#6B7280]'
                  }`}
                >
                  🔒 Prywatna
                </button>
              </div>
            </div>

            {/* Interactive Checklist Preview if present */}
            {checklistLines.length > 0 && (
              <div className="bg-[#F6F7FB] rounded-2xl p-3 space-y-1.5">
                {checklistLines.map(({ line, idx }) => {
                  const checked = line.startsWith('- [x] ');
                  const label = line.slice(6);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => toggleChecklistLine(idx)}
                      className="w-full flex items-center gap-2 text-left cursor-pointer"
                    >
                      <span
                        className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          checked ? 'bg-[#3B6EF6] border-[#3B6EF6] text-white' : 'border-[#3B6EF6]/60 bg-white'
                        }`}
                      >
                        {checked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </span>
                      <span className={`text-xs font-medium ${checked ? 'line-through text-[#9CA3AF]' : 'text-[#111827]'}`}>
                        {label || '...'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={9}
              placeholder="Pisz swobodnie... Wpisz '- [ ] ' na początku linii, żeby dodać punkt checklisty."
              className="w-full text-sm leading-relaxed text-[#1F2937] placeholder:text-[#CBD5E1] focus:outline-none resize-none"
            />
          </form>
        </div>
      )}
    </div>
  );
}
