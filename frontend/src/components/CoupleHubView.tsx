import { useMemo, useState, type FormEvent } from 'react';
import { Check, Heart, MoreHorizontal, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { milestonesApi } from '../lib/api';
import { pluralPl, pluralWord, toLocalDateISO } from '../lib/pastels';
import type { CoupleMilestone, CoupleSettings, User } from '../types';
import { ViewHeader } from './PlanawayUI';

interface CoupleHubViewProps {
  listId?: number;
  listTitle?: string;
  couple: CoupleSettings;
  user: User;
  partner: User | null;
  milestones: CoupleMilestone[];
  onRefresh: () => void;
  onBack: () => void;
  onEditList?: () => void;
}

const EMOJI_CHOICES = ['💕', '🥂', '✈️', '💍', '🎂', '🏠', '🌊', '✨', '🌹', '🎄'];

function daysBetween(isoA: string, isoB: string): number {
  const a = new Date(`${isoA}T12:00:00`).getTime();
  const b = new Date(`${isoB}T12:00:00`).getTime();
  return Math.round((b - a) / 86400000);
}

function daysUntilNextOccurrence(dateISO: string, recurringYearly: boolean, todayISO: string): number {
  if (!recurringYearly) return daysBetween(todayISO, dateISO);
  const [, m, d] = dateISO.split('-').map(Number);
  const nowYear = Number(todayISO.slice(0, 4));
  const candidate = `${nowYear}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  if (candidate >= todayISO) return daysBetween(todayISO, candidate);
  const nextYear = `${nowYear + 1}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return daysBetween(todayISO, nextYear);
}

export function CoupleHubView({
  listId,
  listTitle,
  couple,
  user,
  partner,
  milestones,
  onRefresh,
  onBack,
  onEditList,
}: CoupleHubViewProps) {
  const todayISO = toLocalDateISO();
  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState('');
  const [emoji, setEmoji] = useState('💕');
  const [milestoneDate, setMilestoneDate] = useState(todayISO);
  const [recurringYearly, setRecurringYearly] = useState(true);

  const daysTogether = useMemo(
    () => Math.max(0, daysBetween(couple.relationship_start_date, todayISO)),
    [couple.relationship_start_date, todayISO],
  );
  const yearsTogether = Math.floor(daysTogether / 365);
  const monthsRemainder = Math.floor((daysTogether % 365) / 30);
  const daysToNextAnniversary = useMemo(
    () => daysUntilNextOccurrence(couple.relationship_start_date, true, todayISO),
    [couple.relationship_start_date, todayISO],
  );
  const nextRoundDays = useMemo(() => {
    const step = daysTogether < 500 ? 100 : 500;
    const target = Math.ceil((daysTogether + 1) / step) * step;
    return { target, left: target - daysTogether };
  }, [daysTogether]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await milestonesApi.create({
      title: title.trim(),
      emoji,
      milestone_date: milestoneDate,
      recurring_yearly: recurringYearly,
      list_id: listId ?? null,
    });
    setTitle('');
    setShowModal(false);
    onRefresh();
  };

  return (
    <div className="space-y-4 pb-24 animate-fade-up">
      <ViewHeader
        title={listTitle || 'Licznik związku'}
        onBack={onBack}
        right={
          <>
            <button
              onClick={() => setShowModal(true)}
              className="h-9 px-3 rounded-full bg-[#3B6EF6] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Data
            </button>
            {onEditList && (
              <button onClick={onEditList} className="ios-circle-btn" title="Ustawienia listy">
                <MoreHorizontal className="w-5 h-5" />
              </button>
            )}
          </>
        }
      />

      {/* Big Romantic Counter Hero Card */}
      <section className="ios-card rounded-[30px] p-6 text-center space-y-4">
        <div className="flex items-center justify-center gap-3">
          <span className="w-12 h-12 rounded-full bg-[#EBF2FF] text-2xl flex items-center justify-center">
            {user.avatar_emoji}
          </span>
          <Heart className="w-7 h-7 text-[#E5537A] fill-[#E5537A] animate-heartbeat" />
          <span className="w-12 h-12 rounded-full bg-[#FCE8EE] text-2xl flex items-center justify-center">
            {partner?.avatar_emoji ?? '💕'}
          </span>
        </div>

        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#3B6EF6]">
            Razem od {couple.relationship_start_date}
          </p>
          <p className="text-5xl font-extrabold text-[#111827] tracking-tight mt-1">{daysTogether}</p>
          <p className="font-editorial italic text-xl text-[#6B7280]">
            {pluralWord(daysTogether, 'dzień', 'dni', 'dni')} razem
            {yearsTogether > 0 ? ` (${yearsTogether} r. i ${monthsRemainder} mies.)` : ''}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2 pt-1">
          <div className="rounded-2xl bg-[#F4F6FA] p-3">
            <p className="text-lg font-extrabold text-[#3B6EF6]">{daysToNextAnniversary}d</p>
            <p className="text-[10px] font-semibold text-[#6B7280]">Do rocznicy</p>
          </div>
          <div className="rounded-2xl bg-[#F4F6FA] p-3">
            <p className="text-lg font-extrabold text-[#3B6EF6]">{nextRoundDays.left}d</p>
            <p className="text-[10px] font-semibold text-[#6B7280]">Do {nextRoundDays.target} dni</p>
          </div>
          <div className="rounded-2xl bg-[#FCE8EE]/70 p-3">
            <p className="text-lg font-extrabold text-[#E5537A]">{user.kiss_count} 💋</p>
            <p className="text-[10px] font-semibold text-[#6B7280]">Buziaki</p>
          </div>
        </div>
      </section>

      {/* Important Couple Milestones Timeline */}
      <section className="space-y-2.5">
        <p className="text-xs font-semibold text-[#6B7280] px-1">
          Nasze ważne daty ({milestones.length})
        </p>

        {milestones.length === 0 ? (
          <div className="ios-card rounded-[24px] p-7 text-center space-y-1.5">
            <Sparkles className="w-7 h-7 text-[#3B6EF6]/50 mx-auto" />
            <p className="text-sm font-semibold text-[#374151]">Dodaj Wasze ważne chwile</p>
            <p className="text-xs text-[#9CA3AF]">
              Pierwsza randka, wspólny wyjazd, rocznica — aplikacja odliczy dni do każdej z nich!
            </p>
          </div>
        ) : (
          milestones.map((m) => {
            const diff = daysUntilNextOccurrence(m.milestone_date, m.recurring_yearly, todayISO);
            const badge =
              diff === 0
                ? 'DZIŚ! 🎉'
                : diff > 0
                  ? `Za ${pluralPl(diff, 'dzień', 'dni', 'dni')}`
                  : `${pluralPl(Math.abs(diff), 'dzień', 'dni', 'dni')} temu`;

            return (
              <div
                key={m.id}
                className="ios-card rounded-[22px] px-4 py-3.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-11 h-11 rounded-full bg-[#EBF2FF] text-xl flex items-center justify-center shrink-0">
                    {m.emoji}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[15px] font-bold text-[#111827] truncate">{m.title}</p>
                    <p className="text-xs text-[#6B7280]">
                      {m.milestone_date} {m.recurring_yearly ? '• co roku' : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="px-3 py-1 rounded-full bg-[#DCE8FD] text-[#2554D6] text-xs font-bold">
                    {badge}
                  </span>
                  <button
                    onClick={() => milestonesApi.remove(m.id).then(onRefresh)}
                    className="text-[#CBD5E1] hover:text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </section>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-md rounded-[30px] bg-[#F6F7FB] p-4 space-y-3.5 shadow-2xl animate-fade-up"
          >
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => setShowModal(false)} className="ios-circle-btn">
                <X className="w-4 h-4" />
              </button>
              <h3 className="text-[16px] font-bold text-[#111827]">Ważna data</h3>
              <button
                type="submit"
                className="w-9 h-9 rounded-full bg-[#3B6EF6] text-white flex items-center justify-center shadow-md cursor-pointer"
              >
                <Check className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>

            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Np. Pierwsza randka, Rocznica, Wyjazd w góry..."
              required
              className="w-full px-4 py-3.5 rounded-[18px] bg-white border border-[#DCE8FD] text-[15px] font-semibold"
            />

            <div className="ios-card rounded-[20px] p-3.5 space-y-3">
              <div className="flex flex-wrap gap-2">
                {EMOJI_CHOICES.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setEmoji(em)}
                    className={`w-10 h-10 rounded-full text-lg flex items-center justify-center cursor-pointer ${
                      emoji === em ? 'bg-[#3B6EF6] scale-105' : 'bg-[#F4F6FA]'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>
              <input
                type="date"
                value={milestoneDate}
                onChange={(e) => setMilestoneDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F6F7FB] text-sm font-semibold"
              />
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#111827]">Odliczaj co roku (rocznica)</span>
                <button
                  type="button"
                  onClick={() => setRecurringYearly((v) => !v)}
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${
                    recurringYearly ? 'bg-[#3B6EF6]' : 'bg-[#D1D5DB]'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      recurringYearly ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
