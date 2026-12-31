import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Check, Edit3, Gift, ImagePlus, Lock, MoreHorizontal, Plus, Trash2, X } from 'lucide-react';
import confetti from 'canvas-confetti';
import { giftCalendarsApi } from '../lib/api';
import { toLocalDateISO } from '../lib/pastels';
import type { GiftCalendar, GiftDoorItem, GiftTheme, User } from '../types';
import { ViewHeader } from './PlanawayUI';

interface GiftCalendarViewProps {
  listId?: number;
  listTitle?: string;
  calendars: GiftCalendar[];
  user: User;
  partner: User | null;
  onRefresh: () => void;
  onBack: () => void;
  onEditList?: () => void;
}

const THEME_BANNERS: Record<GiftTheme, { bg: string; accent: string; label: string }> = {
  purple: { bg: 'linear-gradient(135deg, #8B7CF6 0%, #6E5CE6 100%)', accent: '#6E5CE6', label: 'Fioletowy' },
  pink: { bg: 'linear-gradient(135deg, #F093B0 0%, #DE6B93 100%)', accent: '#DE6B93', label: 'Różowy' },
  christmas: { bg: 'linear-gradient(135deg, #23533A 0%, #B83A3A 100%)', accent: '#B83A3A', label: 'Świąteczny' },
  blue: { bg: 'linear-gradient(135deg, #4B7BF5 0%, #3B6EF6 100%)', accent: '#3B6EF6', label: 'Niebieski' },
};

const DOOR_STYLE_META: Record<string, { className: string; bg: string; text: string; label: string }> = {
  pink: { className: '', bg: '#EBA0B8', text: '#FFFFFF', label: 'Różowy' },
  purple: { className: '', bg: '#B9A3EA', text: '#35225F', label: 'Lawendowy' },
  yellow: { className: '', bg: '#EED68C', text: '#634E16', label: 'Słoneczny' },
  teal: { className: '', bg: '#8CC6B8', text: '#1C4A40', label: 'Miętowy' },
  confetti: { className: 'door-confetti', bg: '#FAF9FE', text: '#D9466E', label: 'Konfetti' },
  hearts: { className: 'door-hearts', bg: '#FFF5F8', text: '#C8446C', label: 'Paski & Serca' },
  giftwrap: { className: 'door-giftwrap', bg: '#23533A', text: '#FFFFFF', label: 'Prezent' },
  airmail: { className: '', bg: '#FDFBF7', text: '#B83A3A', label: 'Air Mail' },
};

export function GiftCalendarView({
  listId,
  listTitle,
  calendars,
  user,
  partner,
  onRefresh,
  onBack,
  onEditList,
}: GiftCalendarViewProps) {
  const todayISO = toLocalDateISO();
  const [selectedId, setSelectedId] = useState<number | null>(calendars[0]?.id ?? null);
  const [editMode, setEditMode] = useState(false);

  // Create calendar modal
  const [showCreate, setShowCreate] = useState(false);
  const [cTitle, setCTitle] = useState(`Dla ${partner?.display_name ?? 'Ciebie'}`);
  const [cSubtitle, setCSubtitle] = useState('POWODY ZA KTÓRE CIĘ KOCHAM');
  const [cTheme, setCTheme] = useState<GiftTheme>('purple');
  const [cDays, setCDays] = useState('12');
  const [cStartDate, setCStartDate] = useState(todayISO);

  // Opened postcard modal (matches IMG_4300 & IMG_4296)
  const [openedDoor, setOpenedDoor] = useState<GiftDoorItem | null>(null);
  // Day editor modal (matches IMG_4297)
  const [editingDoor, setEditingDoor] = useState<GiftDoorItem | null>(null);
  const [dTitle, setDTitle] = useState('');
  const [dNote, setDNote] = useState('');
  const [dPhoto, setDPhoto] = useState('');
  const [dStyle, setDStyle] = useState('pink');

  const activeCal = useMemo(
    () => calendars.find((c) => c.id === selectedId) ?? calendars[0] ?? null,
    [calendars, selectedId],
  );

  const isDoorUnlocked = (cal: GiftCalendar, dayNum: number) => {
    const start = new Date(`${cal.start_date}T00:00:00`);
    const unlockDate = new Date(start);
    unlockDate.setDate(start.getDate() + (dayNum - 1));
    return toLocalDateISO(unlockDate) <= todayISO;
  };

  const getDoorDateLabel = (cal: GiftCalendar, dayNum: number) => {
    const start = new Date(`${cal.start_date}T12:00:00`);
    const d = new Date(start);
    d.setDate(start.getDate() + (dayNum - 1));
    return new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long' }).format(d);
  };

  const handleDoorTap = async (cal: GiftCalendar, door: GiftDoorItem) => {
    if (editMode) {
      setEditingDoor(door);
      setDTitle(door.title);
      setDNote(door.note);
      setDPhoto(door.photo_url ?? '');
      setDStyle(door.style || 'pink');
      return;
    }

    if (!isDoorUnlocked(cal, door.day) && cal.owner_id !== user.id) {
      return;
    }

    if (!door.opened_at) {
      const updatedDoors = cal.doors.map((d) =>
        d.day === door.day ? { ...d, opened_at: new Date().toISOString() } : d,
      );
      await giftCalendarsApi.update(cal.id, { doors: updatedDoors });
      confetti({
        particleCount: 55,
        spread: 65,
        origin: { y: 0.6 },
        colors: ['#3B6EF6', '#EC4899', '#F59E0B', '#8B5CF6'],
      });
      onRefresh();
      setOpenedDoor({ ...door, opened_at: new Date().toISOString() });
    } else {
      setOpenedDoor(door);
    }
  };

  const handleSaveDoor = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeCal || !editingDoor) return;
    const updatedDoors = activeCal.doors.map((d) =>
      d.day === editingDoor.day
        ? { ...d, title: dTitle.trim() || `Dzień ${d.day}`, note: dNote, photo_url: dPhoto || null, style: dStyle }
        : d,
    );
    await giftCalendarsApi.update(activeCal.id, { doors: updatedDoors });
    setEditingDoor(null);
    onRefresh();
  };

  const handleCreateCalendar = async (e: FormEvent) => {
    e.preventDefault();
    if (!cTitle.trim()) return;
    const created = await giftCalendarsApi.create({
      title: cTitle.trim(),
      subtitle: cSubtitle.trim() || 'ODLICZANIE DLA CIEBIE',
      from_name: user.display_name,
      theme: cTheme,
      start_date: cStartDate,
      total_days: Math.max(1, Math.min(31, Number(cDays) || 12)),
      visibility: 'shared',
      list_id: listId ?? null,
    });
    setSelectedId(created.id);
    setShowCreate(false);
    setEditMode(true);
    onRefresh();
  };

  const handleDoorPhoto = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setDPhoto(reader.result);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-4 pb-20 animate-fade-up">
      <ViewHeader
        title={listTitle || 'Kalendarz niespodzianek'}
        onBack={onBack}
        right={
          <>
            {activeCal && (
              <button
                onClick={() => setEditMode((v) => !v)}
                className={`h-9 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                  editMode ? 'bg-[#3B6EF6] text-white' : 'ios-glass text-[#3B6EF6]'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" /> {editMode ? 'Gotowe' : 'Edytuj'}
              </button>
            )}
            <button onClick={() => setShowCreate(true)} className="ios-circle-btn" title="Nowy kalendarz">
              <Plus className="w-4 h-4" />
            </button>
            {onEditList && (
              <button onClick={onEditList} className="ios-circle-btn" title="Ustawienia listy">
                <MoreHorizontal className="w-5 h-5" />
              </button>
            )}
          </>
        }
      />

      {/* Calendar Selector Pills if multiple */}
      {calendars.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {calendars.map((c) => (
            <button
              key={c.id}
              onClick={() => setSelectedId(c.id)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                activeCal?.id === c.id ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-white text-[#6B7280]'
              }`}
            >
              🎁 {c.title}
            </button>
          ))}
        </div>
      )}

      {!activeCal ? (
        <div className="ios-card rounded-[28px] p-8 text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-full bg-[#EBF2FF] text-[#3B6EF6] flex items-center justify-center">
            <Gift className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-[#111827]">Mały prezent za każdym okienkiem</h3>
          <p className="text-xs text-[#6B7280] max-w-xs mx-auto">
            Stwórz romantyczny kalendarz odliczania ze zdjęciami, pocztówkami i wiadomościami otwieranymi codziennie!
          </p>
          <button
            onClick={() => setShowCreate(true)}
            className="px-5 py-3 rounded-full bg-[#3B6EF6] text-white text-sm font-semibold shadow-md cursor-pointer"
          >
            Stwórz pierwszy kalendarz 🎁
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Colorful Planaway Banner Header (matches IMG_4301) */}
          <div
            className="rounded-[26px] p-5 text-center text-white shadow-lg relative overflow-hidden"
            style={{ background: THEME_BANNERS[activeCal.theme]?.bg ?? THEME_BANNERS.purple.bg }}
          >
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/80">
              {activeCal.subtitle}
            </p>
            <h2 className="font-editorial italic text-3xl font-bold mt-1">{activeCal.title}</h2>
            <p className="text-xs text-white/90 mt-1">z miłością od {activeCal.from_name}</p>
            <p className="text-[11px] font-semibold text-white/80 mt-2">
              {activeCal.doors.filter((d) => d.opened_at).length} z {activeCal.total_days} otwartych •{' '}
              {editMode ? 'Kliknij okienko, aby je edytować' : 'Okienko czeka!'}
            </p>
          </div>

          {/* BENTO ADVENT DOOR GRID (matches IMG_4301) */}
          <div className="grid grid-cols-3 gap-2.5 auto-rows-[102px]">
            {activeCal.doors.map((door, idx) => {
              const unlocked = isDoorUnlocked(activeCal, door.day);
              const isOpened = Boolean(door.opened_at) && !editMode;
              const styleMeta = DOOR_STYLE_META[door.style] ?? DOOR_STYLE_META.pink;
              // Bento varied sizes like Planaway screenshots!
              const spanClass =
                idx === 0 || idx === 11
                  ? 'col-span-2 row-span-2'
                  : idx === 3 || idx === 6
                    ? 'row-span-2'
                    : '';

              return (
                <button
                  key={door.day}
                  onClick={() => handleDoorTap(activeCal, door)}
                  style={isOpened ? undefined : { backgroundColor: styleMeta.bg, color: styleMeta.text }}
                  className={`${spanClass} ${!isOpened ? styleMeta.className : 'bg-white'} rounded-[22px] p-3 relative overflow-hidden border-2 ${
                    isOpened ? 'border-slate-200/80 shadow-sm' : 'border-dashed border-white/60 shadow-md'
                  } flex flex-col justify-between text-left transition-transform active:scale-95 cursor-pointer`}
                >
                  {isOpened ? (
                    /* Opened Polaroid Preview inside door! */
                    <div className="w-full h-full flex flex-col items-center justify-center text-center gap-1.5">
                      <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-slate-500/80 text-white text-[10px] font-bold flex items-center justify-center">
                        {door.day}
                      </span>
                      {door.photo_url ? (
                        <img
                          src={door.photo_url}
                          alt={door.title}
                          className="w-16 h-14 object-cover rounded-lg border-2 border-white shadow-sm"
                        />
                      ) : (
                        <span className="text-2xl">💌</span>
                      )}
                      <p className="text-[11px] font-semibold text-[#374151] line-clamp-2 leading-tight">
                        {door.title}
                      </p>
                    </div>
                  ) : (
                    /* Closed Advent Door with Number + Door Handle Dot */
                    <>
                      <div className="flex items-start justify-between w-full">
                        <span
                          className={`font-editorial font-bold leading-none ${
                            spanClass.includes('col-span-2') ? 'text-4xl' : 'text-2xl'
                          }`}
                        >
                          {door.day}
                        </span>
                        {!unlocked && !editMode && <Lock className="w-3.5 h-3.5 opacity-60" />}
                      </div>

                      {door.style === 'giftwrap' && (
                        <>
                          <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-2.5 bg-[#C93B3B]/90 pointer-events-none" />
                          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-2.5 bg-[#C93B3B]/90 pointer-events-none" />
                        </>
                      )}

                      {/* Cute white door knob dot */}
                      <span className="w-2.5 h-2.5 rounded-full bg-white shadow-sm self-end" />
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* OPENED POSTCARD MODAL (Washi Tape OR Air Mail — matches IMG_4300 & IMG_4296!) */}
      {openedDoor && activeCal && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm animate-fade-up">
            <div className="flex justify-end mb-2">
              <button onClick={() => setOpenedDoor(null)} className="ios-circle-btn">
                <X className="w-4 h-4" />
              </button>
            </div>

            {openedDoor.style === 'airmail' || activeCal.theme === 'christmas' ? (
              /* BY AIR MAIL Striped Postcard (matches IMG_4296) */
              <div className="airmail-border rounded-[20px] shadow-2xl">
                <div className="bg-[#FDFBF7] rounded-[16px] p-5 space-y-4 relative">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-[10px] font-bold tracking-[0.18em] text-[#B83A3A]">BY AIR MAIL</p>
                      <p className="font-editorial italic text-xs text-[#6B7280]">
                        Dzień {openedDoor.day} • {getDoorDateLabel(activeCal, openedDoor.day)}
                      </p>
                    </div>
                    <div className="w-10 h-12 bg-[#B83A3A] text-white rounded-sm flex flex-col items-center justify-center text-[10px] font-bold shadow-xs">
                      <span>🎁</span>
                      <span>{openedDoor.day}</span>
                    </div>
                  </div>

                  {/* Polaroid Frame */}
                  <div className="mx-auto w-48 bg-white p-2.5 pb-6 shadow-md rounded-sm -rotate-1 border border-slate-100">
                    {openedDoor.photo_url ? (
                      <img src={openedDoor.photo_url} alt="" className="w-full h-36 object-cover" />
                    ) : (
                      <div className="w-full h-36 bg-gradient-to-b from-[#2B3D78] to-[#566DA8] flex items-center justify-center text-4xl">
                        ✨
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="font-editorial text-xl font-bold text-[#B83A3A]">{openedDoor.title}</h3>
                    <p className="font-editorial text-[15px] text-[#374151] leading-relaxed whitespace-pre-wrap">
                      {openedDoor.note}
                    </p>
                  </div>

                  <div className="text-right pt-2">
                    <p className="font-editorial italic text-xs text-[#6B7280]">Z miłością,</p>
                    <p className="font-editorial italic text-lg font-bold text-[#B83A3A]">{activeCal.from_name}</p>
                  </div>
                </div>
              </div>
            ) : (
              /* Washi Tape Pastel Postcard (matches IMG_4300) */
              <div className="bg-[#FCFAFF] rounded-[24px] p-6 shadow-2xl border border-purple-100 space-y-4 relative">
                {/* Pink Washi Tape Corners */}
                <div className="absolute -top-2 left-6 w-14 h-4 bg-pink-200/80 -rotate-12 rounded-xs" />
                <div className="absolute -top-2 right-6 w-14 h-4 bg-pink-200/80 rotate-12 rounded-xs" />

                <p className="font-editorial italic text-xs text-[#8B7CF6]">
                  Dzień {openedDoor.day} • {getDoorDateLabel(activeCal, openedDoor.day)}
                </p>

                <div className="mx-auto w-52 bg-white p-2.5 pb-6 shadow-md rounded-sm rotate-1 border border-slate-100">
                  {openedDoor.photo_url ? (
                    <img src={openedDoor.photo_url} alt="" className="w-full h-40 object-cover" />
                  ) : (
                    <div className="w-full h-40 bg-gradient-to-br from-[#F7B887] via-[#E58A8A] to-[#8C6BB1] flex items-center justify-center text-4xl">
                      🌅
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <h3 className="font-editorial text-2xl font-bold text-[#6E5CE6]">{openedDoor.title}</h3>
                  <p className="font-editorial text-[15px] text-[#374151] leading-relaxed whitespace-pre-wrap">
                    {openedDoor.note}
                  </p>
                </div>

                <div className="text-right pt-2">
                  <p className="font-editorial italic text-xs text-[#9CA3AF]">Moc uścisków,</p>
                  <p className="font-editorial italic text-lg font-bold text-[#6E5CE6]">{activeCal.from_name}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* DAY EDITOR MODAL (matches IMG_4297) */}
      {editingDoor && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={handleSaveDoor}
            className="w-full max-w-md rounded-[30px] bg-[#F6F7FB] p-4 space-y-3.5 shadow-2xl max-h-[88dvh] overflow-y-auto animate-fade-up"
          >
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => setEditingDoor(null)} className="ios-circle-btn">
                <X className="w-4 h-4" />
              </button>
              <h3 className="text-[16px] font-bold text-[#111827]">Dzień {editingDoor.day}</h3>
              <button
                type="submit"
                className="w-9 h-9 rounded-full bg-[#3B6EF6] text-white flex items-center justify-center shadow-md cursor-pointer"
              >
                <Check className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>

            <input
              value={dTitle}
              onChange={(e) => setDTitle(e.target.value)}
              placeholder="Tytuł niespodzianki (np. Gorąca czekolada)"
              className="w-full px-4 py-3 rounded-[18px] bg-white border border-[#DCE8FD] text-sm font-semibold"
            />

            <div className="ios-card rounded-[20px] p-3.5 space-y-2">
              <p className="text-xs font-semibold text-[#6B7280]">Wiadomość lub cytat za drzwiczkami</p>
              <textarea
                value={dNote}
                onChange={(e) => setDNote(e.target.value)}
                rows={4}
                placeholder="Co przeczyta po otwarciu tego dnia..."
                className="w-full rounded-xl bg-[#F6F7FB] p-3 font-editorial text-sm text-[#111827]"
              />
            </div>

            <div className="ios-card rounded-[20px] p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#6B7280]">Zdjęcie Polaroid</p>
                <label className="text-xs font-semibold text-[#3B6EF6] inline-flex items-center gap-1 cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5" /> Dodaj zdjęcie
                  <input type="file" accept="image/*" onChange={handleDoorPhoto} className="hidden" />
                </label>
              </div>
              {dPhoto && <img src={dPhoto} alt="" className="w-full h-32 object-cover rounded-xl" />}
            </div>

            <div className="ios-card rounded-[20px] p-3.5 space-y-2">
              <p className="text-xs font-semibold text-[#6B7280]">Styl drzwiczek</p>
              <div className="grid grid-cols-4 gap-2">
                {Object.entries(DOOR_STYLE_META).map(([key, meta]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setDStyle(key)}
                    style={{ backgroundColor: meta.bg, color: meta.text }}
                    className={`${meta.className} h-12 rounded-xl text-[10px] font-bold border-2 cursor-pointer ${
                      dStyle === key ? 'border-[#3B6EF6] scale-105' : 'border-transparent'
                    }`}
                  >
                    {meta.label}
                  </button>
                ))}
              </div>
            </div>
          </form>
        </div>
      )}

      {/* CREATE NEW CALENDAR MODAL */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={handleCreateCalendar}
            className="w-full max-w-md rounded-[30px] bg-[#F6F7FB] p-4 space-y-3.5 shadow-2xl animate-fade-up"
          >
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => setShowCreate(false)} className="ios-circle-btn">
                <X className="w-4 h-4" />
              </button>
              <h3 className="text-[16px] font-bold text-[#111827]">Nowy kalendarz</h3>
              <button
                type="submit"
                className="w-9 h-9 rounded-full bg-[#3B6EF6] text-white flex items-center justify-center shadow-md cursor-pointer"
              >
                <Check className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>

            <input
              value={cTitle}
              onChange={(e) => setCTitle(e.target.value)}
              placeholder="Dla kogo? (np. Dla Ciebie)"
              required
              className="w-full px-4 py-3 rounded-[18px] bg-white border border-[#DCE8FD] text-sm font-semibold"
            />
            <input
              value={cSubtitle}
              onChange={(e) => setCSubtitle(e.target.value)}
              placeholder="Podtytuł (np. ODLICZANIE DO ROCZNICY)"
              className="w-full px-4 py-2.5 rounded-[18px] bg-white text-xs font-semibold"
            />
            <div className="ios-card rounded-[20px] p-3.5 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-semibold text-[#6B7280]">Start odliczania</label>
                  <input
                    type="date"
                    value={cStartDate}
                    onChange={(e) => setCStartDate(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-[#F6F7FB] text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-[#6B7280]">Liczba dni (1–31)</label>
                  <input
                    type="number"
                    inputMode="numeric"
                    step="1"
                    min="1"
                    max="31"
                    value={cDays}
                    onChange={(e) => setCDays(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-[#F6F7FB] text-xs font-semibold"
                  />
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2 pt-1">
                {(Object.keys(THEME_BANNERS) as GiftTheme[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setCTheme(t)}
                    style={{ background: THEME_BANNERS[t].bg }}
                    className={`py-2.5 rounded-xl text-[11px] font-bold text-white cursor-pointer ${
                      cTheme === t ? 'ring-2 ring-offset-2 ring-[#3B6EF6]' : 'opacity-75'
                    }`}
                  >
                    {THEME_BANNERS[t].label}
                  </button>
                ))}
              </div>
            </div>
            {activeCal && (
              <button
                type="button"
                onClick={async () => {
                  await giftCalendarsApi.remove(activeCal.id);
                  setShowCreate(false);
                  onRefresh();
                }}
                className="w-full py-2 text-xs font-semibold text-rose-500 inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Usuń aktualny kalendarz
              </button>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
