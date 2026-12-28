import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CalendarPlus,
  Check,
  Clock,
  GraduationCap,
  Link2,
  MapPin,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { authApi, pwrApi } from '../lib/api';
import { getPwrWeekForDate, toLocalDateISO } from '../lib/pastels';
import type { CoupleSettings, IcsImportResult, PwrItem, PwrKind, Visibility } from '../types';
import { ViewHeader } from './PlanawayUI';

interface PwrHubViewProps {
  listTitle?: string;
  savedUsosUrl?: string;
  items: PwrItem[];
  couple: CoupleSettings;
  onCoupleUpdated: (couple: CoupleSettings) => void;
  onRefresh: () => void;
  onBack: () => void;
  onEditList?: () => void;
}

const PWR_KINDS: Record<PwrKind, { label: string; emoji: string }> = {
  exam: { label: 'Egzamin', emoji: '📝' },
  colloquium: { label: 'Kolokwium', emoji: '📐' },
  lab: { label: 'Laboratorium', emoji: '🧪' },
  project: { label: 'Projekt', emoji: '💻' },
};

function formatCountdown(daysLeft: number): { label: string; tone: string } {
  if (daysLeft < 0) return { label: `${Math.abs(daysLeft)}d temu`, tone: 'bg-slate-100 text-slate-500' };
  if (daysLeft === 0) return { label: 'DZIŚ!', tone: 'bg-rose-100 text-rose-600' };
  if (daysLeft === 1) return { label: 'JUTRO!', tone: 'bg-amber-100 text-amber-700' };
  if (daysLeft <= 7) return { label: `Za ${daysLeft} dni`, tone: 'bg-[#DCE8FD] text-[#2554D6]' };
  return { label: `Za ${daysLeft} dni`, tone: 'bg-[#EBF2FF] text-[#3B6EF6]' };
}

export function PwrHubView({
  listTitle,
  savedUsosUrl = '',
  items,
  couple,
  onCoupleUpdated,
  onRefresh,
  onBack,
  onEditList,
}: PwrHubViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [icsUrl, setIcsUrl] = useState(savedUsosUrl);
  const [icsVis, setIcsVis] = useState<Visibility>('private');
  const [icsBusy, setIcsBusy] = useState(false);
  const [icsResult, setIcsResult] = useState<IcsImportResult | null>(null);
  const [icsError, setIcsError] = useState<string | null>(null);

  useEffect(() => {
    if (savedUsosUrl && !icsUrl) setIcsUrl(savedUsosUrl);
  }, [savedUsosUrl, icsUrl]);

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [course, setCourse] = useState('');
  const [kind, setKind] = useState<PwrKind>('exam');
  const [dueDate, setDueDate] = useState(toLocalDateISO());
  const [dueTime, setDueTime] = useState('09:00');
  const [location, setLocation] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('private');
  const [busy, setBusy] = useState(false);

  const currentWeek = getPwrWeekForDate(
    new Date(),
    couple.pwr_semester_start,
    couple.pwr_odd_week_first,
  );

  const handleFlipParity = async () => {
    const updated = await authApi.updateCouple({
      pwr_odd_week_first: !couple.pwr_odd_week_first,
    });
    onCoupleUpdated(updated);
  };

  const handleImportUrl = async (e: FormEvent) => {
    e.preventDefault();
    if (!icsUrl.trim()) return;
    setIcsBusy(true);
    setIcsError(null);
    setIcsResult(null);
    try {
      const res = await pwrApi.importIcsUrl(icsUrl.trim(), icsVis, 'sky');
      setIcsResult(res);
      onRefresh();
    } catch (err) {
      setIcsError(err instanceof Error ? err.message : 'Nie udało się pobrać planu z linku USOS.');
    } finally {
      setIcsBusy(false);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIcsBusy(true);
    setIcsError(null);
    setIcsResult(null);
    try {
      const text = await file.text();
      const res = await pwrApi.importIcs(text, icsVis, 'sky');
      setIcsResult(res);
      onRefresh();
    } catch (err) {
      setIcsError(err instanceof Error ? err.message : 'Nie udało się zaimportować pliku .ics.');
    } finally {
      setIcsBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleClearImported = async () => {
    setIcsBusy(true);
    try {
      await pwrApi.clearImported();
      setIcsResult(null);
      onRefresh();
    } finally {
      setIcsBusy(false);
    }
  };

  const handleCreateItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      const dt = new Date(`${dueDate}T${dueTime}:00`);
      await pwrApi.createItem({
        title: title.trim(),
        course: course.trim() || 'PWr',
        kind,
        due_at: dt.toISOString(),
        location: location.trim() || null,
        color: 'sky',
        visibility,
      });
      setTitle('');
      setCourse('');
      setLocation('');
      setModalOpen(false);
      onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const openItems = items.filter((i) => !i.completed);
  const doneItems = items.filter((i) => i.completed);

  return (
    <div className="space-y-4 pb-16 animate-fade-up">
      <ViewHeader
        title={listTitle || 'Strefa PWr'}
        onBack={onBack}
        right={
          <>
            <button
              onClick={() => setModalOpen(true)}
              className="h-9 px-3 rounded-full bg-[#3B6EF6] text-white text-xs font-semibold inline-flex items-center gap-1 shadow-sm cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Termin
            </button>
            {onEditList && (
              <button onClick={onEditList} className="ios-circle-btn" title="Ustawienia listy">
                <MoreHorizontal className="w-5 h-5" />
              </button>
            )}
          </>
        }
      />

      {/* TP / TN Banner */}
      <section className="ios-card rounded-[26px] p-5 flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#3B6EF6]">
            Politechnika Wrocławska
          </p>
          <p className="text-xl font-bold text-[#111827] mt-0.5">
            Tydzień {currentWeek === 'TN' ? 'Nieparzysty (TN)' : 'Parzysty (TP)'}
          </p>
          <p className="text-xs text-[#6B7280] mt-0.5">Start semestru: {couple.pwr_semester_start}</p>
        </div>

        <button
          onClick={handleFlipParity}
          className="px-3.5 py-2 rounded-full bg-[#EBF2FF] text-xs font-semibold text-[#3B6EF6] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          {currentWeek === 'TN' ? 'Na TP' : 'Na TN'}
        </button>
      </section>

      {/* USOS Link & ICS Importer */}
      <section className="ios-card rounded-[26px] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#EBF2FF] text-[#3B6EF6] flex items-center justify-center">
              <CalendarPlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-[#111827]">Synchronizacja planu USOS PWr</h3>
              <p className="text-[11px] text-[#6B7280]">Wklej link iCal z USOS → prosto do Kalendarza</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIcsVis((v) => (v === 'private' ? 'shared' : 'private'))}
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
              icsVis === 'shared' ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-[#F4F6FA] text-[#374151]'
            }`}
          >
            {icsVis === 'shared' ? '💕 Wspólne' : '🔒 Prywatne'}
          </button>
        </div>

        {/* Direct USOS URL form */}
        <form onSubmit={handleImportUrl} className="space-y-2">
          <div className="relative">
            <Link2 className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="url"
              value={icsUrl}
              onChange={(e) => setIcsUrl(e.target.value)}
              placeholder="https://apps.usos.pwr.edu.pl/services/tt/upcoming_ical?..."
              className="w-full pl-9 pr-3 py-2.5 rounded-2xl bg-[#F6F7FB] border border-slate-200/70 text-xs font-medium text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#3B6EF6]/25 focus:bg-white"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={icsBusy || !icsUrl.trim()}
              className="flex-1 py-3 rounded-full bg-[#3B6EF6] text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${icsBusy ? 'animate-spin' : ''}`} />
              {icsBusy ? 'Pobieranie z USOS...' : savedUsosUrl ? 'Synchronizuj plan z USOS' : 'Importuj z linku USOS'}
            </button>
            <button
              type="button"
              disabled={icsBusy}
              onClick={handleClearImported}
              className="px-4 py-3 rounded-full bg-[#F2F4F8] text-[#6B7280] hover:text-rose-500 text-xs font-semibold cursor-pointer"
            >
              Wyczyść
            </button>
          </div>
        </form>

        <input
          ref={fileInputRef}
          type="file"
          accept=".ics,text/calendar"
          onChange={handleFileChange}
          className="hidden"
        />

        <button
          type="button"
          disabled={icsBusy}
          onClick={() => fileInputRef.current?.click()}
          className="w-full py-2 rounded-full bg-[#F4F6FA] text-[#6B7280] hover:text-[#3B6EF6] font-semibold text-[11px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          Lub wgraj lokalny plik .ics
        </button>

        {icsResult && (
          <div className="rounded-2xl bg-[#EBF2FF] p-3 text-xs font-semibold text-[#2554D6] space-y-1">
            <p>
              ✓ Zaimportowano {icsResult.imported} zajęć (pominięto duplikaty: {icsResult.skipped_duplicates})
            </p>
            {icsResult.sample_titles.length > 0 && (
              <p className="text-[11px] opacity-80">M.in.: {icsResult.sample_titles.join(', ')}</p>
            )}
          </div>
        )}
        {icsError && (
          <div className="rounded-2xl bg-rose-50 p-3 text-xs font-semibold text-rose-600">{icsError}</div>
        )}
      </section>

      {/* Exams & Deadlines */}
      <section className="space-y-2.5">
        <h3 className="font-bold text-sm text-[#111827] flex items-center gap-1.5 px-1">
          <GraduationCap className="w-4 h-4 text-[#3B6EF6]" />
          Egzaminy, Laby i Projekty ({openItems.length})
        </h3>

        {openItems.length === 0 ? (
          <div className="ios-card rounded-[24px] p-6 text-center space-y-1">
            <p className="text-sm font-semibold text-[#374151]">Brak nadchodzących deadlinów</p>
            <p className="text-xs text-[#9CA3AF]">Dodaj egzaminy lub projekty, aby włączyć odliczanie.</p>
          </div>
        ) : (
          openItems.map((item) => {
            const kindInfo = PWR_KINDS[item.kind] ?? PWR_KINDS.exam;
            const cd = formatCountdown(item.days_left);
            const dueFormatted = new Date(item.due_at).toLocaleString('pl-PL', {
              day: 'numeric',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            });

            return (
              <div key={item.id} className="ios-card rounded-[22px] p-4 flex items-start gap-3">
                <button
                  onClick={() => pwrApi.updateItem(item.id, { completed: true }).then(onRefresh)}
                  className="mt-0.5 w-6 h-6 rounded-full border-2 border-[#3B6EF6]/60 bg-white shrink-0 cursor-pointer"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-sm text-[#111827]">{item.title}</p>
                      <p className="text-xs text-[#6B7280]">{item.course}</p>
                    </div>
                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${cd.tone}`}>
                      {cd.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 flex-wrap mt-2 text-[11px] text-[#6B7280]">
                    <span className="px-2 py-0.5 rounded-full bg-[#F4F6FA] font-semibold">
                      {kindInfo.emoji} {kindInfo.label}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {dueFormatted}
                    </span>
                    {item.location && (
                      <span className="inline-flex items-center gap-0.5">
                        <MapPin className="w-3 h-3" /> {item.location}
                      </span>
                    )}
                    <button
                      onClick={() => pwrApi.removeItem(item.id).then(onRefresh)}
                      className="ml-auto text-[#CBD5E1] hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}

        {doneItems.length > 0 && (
          <div className="ios-inset rounded-[20px] p-3.5 space-y-1.5">
            <p className="text-xs font-semibold text-[#3B6EF6]">Zaliczone ({doneItems.length})</p>
            {doneItems.map((item) => (
              <div key={item.id} className="flex items-center gap-2.5 opacity-75">
                <button
                  onClick={() => pwrApi.updateItem(item.id, { completed: false }).then(onRefresh)}
                  className="w-5 h-5 rounded-full bg-[#3B6EF6] text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Check className="w-3 h-3 stroke-[3]" />
                </button>
                <span className="flex-1 text-xs line-through text-[#6B7280]">
                  {item.title} ({item.course})
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={handleCreateItem}
            className="w-full max-w-md rounded-[30px] bg-[#F6F7FB] p-4 space-y-3.5 shadow-2xl animate-fade-up"
          >
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => setModalOpen(false)} className="ios-circle-btn">
                <X className="w-4 h-4" />
              </button>
              <h3 className="text-[16px] font-bold text-[#111827]">Nowy termin PWr</h3>
              <button
                type="submit"
                disabled={busy}
                className="w-9 h-9 rounded-full bg-[#3B6EF6] text-white flex items-center justify-center shadow-md cursor-pointer"
              >
                <Check className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>

            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Np. Egzamin pisemny, Oddanie projektu..."
              required
              className="w-full px-4 py-3 rounded-[18px] bg-white border border-[#DCE8FD] text-sm font-semibold"
            />
            <input
              value={course}
              onChange={(e) => setCourse(e.target.value)}
              placeholder="Przedmiot (np. Systemy Operacyjne)"
              className="w-full px-4 py-2.5 rounded-[18px] bg-white text-xs font-semibold"
            />
            <div className="flex items-center gap-1.5 flex-wrap">
              {(Object.keys(PWR_KINDS) as PwrKind[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKind(k)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                    kind === k ? 'bg-[#3B6EF6] text-white' : 'bg-white text-[#374151]'
                  }`}
                >
                  {PWR_KINDS[k].emoji} {PWR_KINDS[k].label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                required
                className="px-3 py-2.5 rounded-2xl bg-white text-xs font-semibold"
              />
              <input
                type="time"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                className="px-3 py-2.5 rounded-2xl bg-white text-xs font-semibold"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Sala (np. C-13 s. 2.15)"
                className="px-3 py-2.5 rounded-2xl bg-white text-xs"
              />
              <button
                type="button"
                onClick={() => setVisibility((v) => (v === 'private' ? 'shared' : 'private'))}
                className={`rounded-2xl text-xs font-semibold cursor-pointer ${
                  visibility === 'shared' ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-white text-[#374151]'
                }`}
              >
                {visibility === 'shared' ? '💕 Wspólne' : '🔒 Prywatne'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
