import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar as CalendarIcon, Check, Eraser, Lock, MoreHorizontal, Palette, PenTool, Trash2, X } from 'lucide-react';
import { journalApi } from '../lib/api';
import { toLocalDateISO } from '../lib/pastels';
import type { JournalEntry } from '../types';
import { ViewHeader } from './PlanawayUI';

interface JournalViewProps {
  listTitle?: string;
  entries: JournalEntry[];
  onRefresh: () => void;
  onBack: () => void;
  onEditList?: () => void;
}

const MOODS = ['😊', '🥰', '😌', '✨', '😴', '🌧️', '😤', '🥳'];
const BRUSH_COLORS = ['#111827', '#3B6EF6', '#EC4899', '#F59E0B', '#10B981', '#8B5CF6', '#EF4444'];

export function JournalView({ listTitle, entries, onRefresh, onBack, onEditList }: JournalViewProps) {
  const todayISO = toLocalDateISO();
  const [selectedDate, setSelectedDate] = useState(todayISO);
  const [view, setView] = useState<'entry' | 'calendar'>('entry');
  const [showSketch, setShowSketch] = useState(false);

  const existing = useMemo(
    () => entries.find((e) => e.entry_date === selectedDate) ?? null,
    [entries, selectedDate],
  );

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [mood, setMood] = useState('😊');
  const [drawingData, setDrawingData] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  // Canvas drawing state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [brushColor, setBrushColor] = useState('#3B6EF6');

  useEffect(() => {
    setTitle(existing?.title ?? '');
    setContent(existing?.content ?? '');
    setMood(existing?.mood ?? '😊');
    setDrawingData(existing?.drawing_data ?? null);
  }, [existing, selectedDate]);

  const wordCount = useMemo(() => {
    const words = content.trim().split(/\s+/).filter(Boolean);
    return words.length;
  }, [content]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await journalApi.upsert({
        entry_date: selectedDate,
        title: title.trim() || 'Wpis dnia',
        content,
        mood,
        drawing_data: drawingData,
      });
      setSavedToast(true);
      window.setTimeout(() => setSavedToast(false), 2000);
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  // HTML5 Sketch Pad helpers
  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    drawingRef.current = true;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.strokeStyle = brushColor;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const onPointerUp = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  const saveCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setDrawingData(canvas.toDataURL('image/png'));
    setShowSketch(false);
  };

  useEffect(() => {
    if (showSketch && canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvasRef.current.width, canvasRef.current.height);
        if (drawingData) {
          const img = new Image();
          img.onload = () => ctx.drawImage(img, 0, 0);
          img.src = drawingData;
        }
      }
    }
  }, [showSketch, drawingData]);

  // Calendar grid for current selected month
  const calDate = new Date(`${selectedDate}T12:00:00`);
  const year = calDate.getFullYear();
  const month = calDate.getMonth();
  const monthLabel = new Intl.DateTimeFormat('pl-PL', { month: 'long', year: 'numeric' }).format(calDate);
  const firstDayOffset = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const entriesByDate = useMemo(() => {
    const m: Record<string, JournalEntry> = {};
    for (const e of entries) m[e.entry_date] = e;
    return m;
  }, [entries]);

  const monthDrawings = entries.filter(
    (e) => e.drawing_data && e.entry_date.startsWith(`${year}-${String(month + 1).padStart(2, '0')}`),
  );

  return (
    <div className="space-y-4 pb-20 animate-fade-up">
      <ViewHeader
        title={listTitle || 'Dziennik'}
        onBack={onBack}
        right={
          <>
            <button
              onClick={() => setView((v) => (v === 'entry' ? 'calendar' : 'entry'))}
              className="ios-circle-btn"
              title="Kalendarz dziennika"
            >
              <CalendarIcon className="w-4 h-4" />
            </button>
            {view === 'entry' && (
              <button
                onClick={handleSave}
                disabled={saving}
                className="w-9 h-9 rounded-full bg-[#3B6EF6] text-white flex items-center justify-center shadow-md cursor-pointer"
                title="Zapisz wpis"
              >
                <Check className="w-4 h-4 stroke-[2.5]" />
              </button>
            )}
            {onEditList && (
              <button onClick={onEditList} className="ios-circle-btn" title="Ustawienia listy">
                <MoreHorizontal className="w-5 h-5" />
              </button>
            )}
          </>
        }
      />

      {/* Strict Privacy Pill */}
      <div className="flex items-center justify-between px-1">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EBF2FF] text-[#2554D6] text-[11px] font-semibold">
          <Lock className="w-3 h-3" /> Wyłącznie prywatny (tylko dla Ciebie)
        </span>
        {savedToast && <span className="text-xs font-semibold text-emerald-600">Zapisano ✓</span>}
      </div>

      {view === 'entry' ? (
        /* EDITORIAL JOURNAL PAGE (matches IMG_4290) */
        <div className="ios-card rounded-[28px] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3 py-1.5 rounded-full bg-[#F4F6FA] text-xs font-semibold text-[#3B6EF6]"
            />
            <span className="text-xs font-medium text-[#9CA3AF]">{wordCount} słów</span>
          </div>

          {/* Mood Strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {MOODS.map((m) => (
              <button
                key={m}
                onClick={() => setMood(m)}
                className={`w-9 h-9 rounded-full flex items-center justify-center text-lg shrink-0 cursor-pointer transition-transform ${
                  mood === m ? 'bg-[#DCE8FD] scale-110 ring-2 ring-[#3B6EF6]/40' : 'bg-[#F6F7FB]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          {/* Editorial Serif Title */}
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Przytulna, leniwa sobota..."
            className="w-full font-editorial text-2xl font-bold text-[#111827] placeholder:text-[#CBD5E1] focus:outline-none bg-transparent"
          />

          {/* Drawing Preview / Draw Your Day Button */}
          {drawingData ? (
            <div className="relative rounded-2xl overflow-hidden border border-slate-200/70 bg-white p-2 shadow-xs">
              <img src={drawingData} alt="Rysunek dnia" className="w-full h-40 object-contain rounded-xl" />
              <div className="flex items-center justify-end gap-2 pt-1.5">
                <button
                  onClick={() => setShowSketch(true)}
                  className="text-xs font-semibold text-[#3B6EF6] cursor-pointer"
                >
                  Popraw rysunek
                </button>
                <button
                  onClick={() => setDrawingData(null)}
                  className="text-xs font-semibold text-rose-500 cursor-pointer"
                >
                  Usuń
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setShowSketch(true)}
              className="w-full py-2.5 rounded-2xl border border-dashed border-[#C5DAFC] bg-[#F7FAFF] text-[#3B6EF6] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <PenTool className="w-3.5 h-3.5" /> Narysuj swój dzień
            </button>
          )}

          {/* Editorial Serif Body */}
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={10}
            placeholder="Jak dziś minął Twój dzień? Co chcesz zapamiętać..."
            className="w-full font-editorial text-[16px] leading-relaxed text-[#1F2937] placeholder:text-[#CBD5E1] focus:outline-none bg-transparent resize-none"
          />

          {existing && (
            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                onClick={async () => {
                  await journalApi.remove(existing.id);
                  onRefresh();
                }}
                className="text-xs font-semibold text-rose-500 inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Usuń wpis
              </button>
            </div>
          )}
        </div>
      ) : (
        /* JOURNAL MONTHLY CALENDAR WITH DRAWINGS (matches IMG_4291) */
        <div className="space-y-4">
          <div className="ios-card rounded-[26px] p-4 space-y-3">
            <h3 className="text-center text-base font-bold text-[#111827] capitalize">{monthLabel}</h3>
            <div className="grid grid-cols-7 gap-1.5 text-center">
              {['P', 'W', 'Ś', 'C', 'P', 'S', 'N'].map((d, i) => (
                <span key={i} className="text-[10px] font-bold text-[#9CA3AF]">
                  {d}
                </span>
              ))}
              {Array.from({ length: firstDayOffset }).map((_, i) => (
                <div key={`e-${i}`} />
              ))}
              {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((dayNum) => {
                const iso = toLocalDateISO(new Date(year, month, dayNum));
                const ent = entriesByDate[iso];
                return (
                  <button
                    key={iso}
                    onClick={() => {
                      setSelectedDate(iso);
                      setView('entry');
                    }}
                    className={`aspect-square rounded-xl border flex flex-col items-center justify-center relative overflow-hidden cursor-pointer ${
                      ent
                        ? 'bg-[#F7FAFF] border-[#DCE8FD]'
                        : iso === todayISO
                          ? 'bg-[#DCE8FD] border-[#3B6EF6]'
                          : 'bg-[#F8F9FC] border-transparent'
                    }`}
                  >
                    {ent?.drawing_data ? (
                      <img src={ent.drawing_data} alt="" className="w-full h-full object-cover opacity-85" />
                    ) : ent ? (
                      <span className="text-base">{ent.mood}</span>
                    ) : (
                      <span className="text-xs font-semibold text-[#6B7280]">{dayNum}</span>
                    )}
                    <span className="absolute top-0.5 left-1 text-[8px] font-bold text-[#374151]">
                      {dayNum}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="text-center text-xs text-[#6B7280]">
              {entries.length} zapisanych dni • {monthDrawings.length} rysunków w tym miesiącu
            </p>
          </div>

          {monthDrawings.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#374151] px-1">Rysunki z tego miesiąca</p>
              <div className="grid grid-cols-2 gap-3">
                {monthDrawings.map((ent) => (
                  <button
                    key={ent.id}
                    onClick={() => {
                      setSelectedDate(ent.entry_date);
                      setView('entry');
                    }}
                    className="ios-card rounded-[20px] p-2.5 text-center space-y-1.5 cursor-pointer"
                  >
                    <img
                      src={ent.drawing_data!}
                      alt={ent.title}
                      className="w-full h-28 object-contain rounded-xl bg-white"
                    />
                    <p className="text-[11px] font-semibold text-[#6B7280]">
                      {ent.entry_date} {ent.mood}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* HTML5 SKETCH MODAL */}
      {showSketch && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-[28px] bg-[#F6F7FB] p-4 space-y-3 shadow-2xl animate-fade-up">
            <div className="flex items-center justify-between">
              <button onClick={() => setShowSketch(false)} className="ios-circle-btn">
                <X className="w-4 h-4" />
              </button>
              <h3 className="text-sm font-bold text-[#111827] inline-flex items-center gap-1.5">
                <Palette className="w-4 h-4 text-[#3B6EF6]" /> Narysuj swój dzień
              </h3>
              <button
                onClick={saveCanvas}
                className="w-9 h-9 rounded-full bg-[#3B6EF6] text-white flex items-center justify-center cursor-pointer"
              >
                <Check className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>

            <canvas
              ref={canvasRef}
              width={320}
              height={240}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerLeave={onPointerUp}
              className="w-full rounded-2xl bg-white border border-slate-200 touch-none cursor-crosshair shadow-inner"
            />

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                {BRUSH_COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => setBrushColor(c)}
                    style={{ backgroundColor: c }}
                    className={`w-7 h-7 rounded-full cursor-pointer ${
                      brushColor === c ? 'ring-2 ring-offset-2 ring-[#3B6EF6]' : ''
                    }`}
                  />
                ))}
              </div>
              <button
                onClick={clearCanvas}
                className="px-3 py-1.5 rounded-full bg-white text-xs font-semibold text-[#6B7280] inline-flex items-center gap-1 cursor-pointer"
              >
                <Eraser className="w-3.5 h-3.5" /> Wyczyść
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
