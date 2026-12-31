import { useMemo, useState, type FormEvent } from 'react';
import { Check, CheckCircle2, MoreHorizontal, Trash2, Wallet, X } from 'lucide-react';
import { expensesApi } from '../lib/api';
import { toLocalDateISO } from '../lib/pastels';
import type { ExpenseItem, SplitMode, User } from '../types';
import { BottomSearchFab, ViewHeader } from './PlanawayUI';

interface BudgetViewProps {
  listId?: number;
  listTitle?: string;
  items: ExpenseItem[];
  user: User;
  partner: User | null;
  onRefresh: () => void;
  onBack: () => void;
  onEditList?: () => void;
}

const EXPENSE_CATEGORIES = [
  { name: 'Jedzenie', emoji: '🍕' },
  { name: 'Randki', emoji: '💕' },
  { name: 'Zakupy', emoji: '🛒' },
  { name: 'Dom', emoji: '🏠' },
  { name: 'Podróże', emoji: '✈️' },
  { name: 'Prezenty', emoji: '🎁' },
  { name: 'Inne', emoji: '📦' },
];

export function BudgetView({
  listId,
  listTitle,
  items,
  user,
  partner,
  onRefresh,
  onBack,
  onEditList,
}: BudgetViewProps) {
  const todayISO = toLocalDateISO();
  const currentMonthPrefix = todayISO.slice(0, 7);
  const [monthFilter, setMonthFilter] = useState<'month' | 'all'>('month');
  const [search, setSearch] = useState('');

  // Create modal
  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Jedzenie');
  const [splitMode, setSplitMode] = useState<SplitMode>('half');
  const [paidById, setPaidById] = useState<number>(user.id);
  const [expenseDate, setExpenseDate] = useState(todayISO);

  const visibleItems = useMemo(() => {
    return items.filter((e) => {
      if (monthFilter === 'month' && !e.expense_date.startsWith(currentMonthPrefix)) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (!e.title.toLowerCase().includes(q) && !e.category.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [items, monthFilter, currentMonthPrefix, search]);

  const totalSpent = useMemo(
    () => visibleItems.reduce((acc, it) => acc + it.amount, 0),
    [visibleItems],
  );

  // Compute unsettled couple balance: positive => partner owes current user; negative => current user owes partner
  const coupleBalance = useMemo(() => {
    let net = 0;
    for (const it of items) {
      if (it.settled || it.split_mode === 'personal') continue;
      const share = it.split_mode === 'half' ? it.amount / 2 : it.amount;
      if (it.paid_by_id === user.id) net += share;
      else net -= share;
    }
    return Math.round(net * 100) / 100;
  }, [items, user.id]);

  const byCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const it of visibleItems) {
      map[it.category] = (map[it.category] ?? 0) + it.amount;
    }
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [visibleItems]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const num = Number(amount.replace(',', '.'));
    if (!title.trim() || !num || num <= 0) return;
    await expensesApi.create({
      title: title.trim(),
      amount: num,
      currency: 'zł',
      category,
      split_mode: splitMode,
      paid_by_id: paidById,
      expense_date: expenseDate,
      visibility: splitMode === 'personal' ? 'private' : 'shared',
      list_id: listId ?? null,
    });
    setTitle('');
    setAmount('');
    setShowModal(false);
    onRefresh();
  };

  return (
    <div className="space-y-4 pb-24 animate-fade-up">
      <ViewHeader
        title={listTitle || 'Budżet i wydatki'}
        onBack={onBack}
        right={
          onEditList ? (
            <button onClick={onEditList} className="ios-circle-btn" title="Ustawienia listy">
              <MoreHorizontal className="w-5 h-5" />
            </button>
          ) : undefined
        }
      />

      {/* Monthly Total + Couple 50/50 Settlement Card */}
      <div className="ios-card rounded-[26px] p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#6B7280]">
              {monthFilter === 'month' ? 'Wydatki w tym miesiącu' : 'Wszystkie wydatki'}
            </p>
            <p className="text-3xl font-extrabold text-[#111827] mt-0.5">
              {totalSpent.toFixed(2)} <span className="text-base font-bold text-[#3B6EF6]">zł</span>
            </p>
          </div>
          <div className="p-1 rounded-full bg-[#EBEEF5] flex gap-1">
            <button
              onClick={() => setMonthFilter('month')}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                monthFilter === 'month' ? 'bg-white text-[#111827] shadow-xs' : 'text-[#6B7280]'
              }`}
            >
              Miesiąc
            </button>
            <button
              onClick={() => setMonthFilter('all')}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                monthFilter === 'all' ? 'bg-white text-[#111827] shadow-xs' : 'text-[#6B7280]'
              }`}
            >
              Wszystkie
            </button>
          </div>
        </div>

        {/* Automatic Couple Split Balance */}
        <div className="rounded-[20px] bg-[#EBF2FF] p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#2554D6]">
              Rozliczenie pary
            </p>
            <p className="text-sm font-bold text-[#111827] mt-0.5">
              {Math.abs(coupleBalance) < 0.01
                ? 'Jesteście na zero! ✨'
                : coupleBalance > 0
                  ? `${partner?.display_name ?? 'Partner'} wisi Ci ${coupleBalance.toFixed(2)} zł`
                  : `Wisisz ${partner?.display_name ?? 'Partnerowi'} ${Math.abs(coupleBalance).toFixed(2)} zł`}
            </p>
          </div>
          {Math.abs(coupleBalance) >= 0.01 && (
            <button
              onClick={() => expensesApi.settleAll(listId).then(onRefresh)}
              className="px-3.5 py-2 rounded-full bg-[#3B6EF6] text-white text-xs font-semibold shrink-0 cursor-pointer inline-flex items-center gap-1"
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> Rozlicz
            </button>
          )}
        </div>

        {/* Category breakdown pills */}
        {byCategory.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {byCategory.map(([cat, sum]) => {
              const emoji = EXPENSE_CATEGORIES.find((c) => c.name === cat)?.emoji ?? '📦';
              return (
                <span
                  key={cat}
                  className="px-2.5 py-1 rounded-full bg-[#F4F6FA] text-xs font-semibold text-[#374151]"
                >
                  {emoji} {cat}: {sum.toFixed(0)} zł
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* Expenses List */}
      <div className="space-y-2">
        {visibleItems.length === 0 ? (
          <div className="ios-card rounded-[24px] p-8 text-center space-y-1.5">
            <Wallet className="w-8 h-8 text-[#3B6EF6]/50 mx-auto" />
            <p className="text-sm font-semibold text-[#374151]">Brak wydatków</p>
            <p className="text-xs text-[#9CA3AF]">Dodaj pierwszy wspólny wydatek przyciskiem + poniżej.</p>
          </div>
        ) : (
          visibleItems.map((it) => {
            const catEmoji = EXPENSE_CATEGORIES.find((c) => c.name === it.category)?.emoji ?? '📦';
            const payerLabel =
              it.paid_by_id === user.id ? user.display_name : partner?.display_name ?? 'Partner';
            return (
              <div
                key={it.id}
                className="ios-card rounded-[20px] px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-[#F4F6FA] text-lg flex items-center justify-center shrink-0">
                    {catEmoji}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[15px] font-bold text-[#111827] truncate">{it.title}</p>
                    <p className="text-[11px] text-[#6B7280] truncate">
                      Zapłacił(a): {payerLabel} • {it.expense_date}
                      {it.split_mode === 'half' ? ' • 50/50' : it.split_mode === 'personal' ? ' • Prywatny' : ''}
                      {it.settled ? ' • ✓ Rozliczone' : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sm font-extrabold text-[#111827]">
                    {it.amount.toFixed(2)} {it.currency}
                  </span>
                  <button
                    onClick={() => expensesApi.remove(it.id).then(onRefresh)}
                    className="text-[#CBD5E1] hover:text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <BottomSearchFab
        query={search}
        onQueryChange={setSearch}
        placeholder="Szukaj wydatków..."
        onAdd={() => setShowModal(true)}
      />

      {/* ADD EXPENSE MODAL */}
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
              <h3 className="text-[16px] font-bold text-[#111827]">Nowy wydatek</h3>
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
              placeholder="Np. Kolacja sushi, Zakupy w Lidlu..."
              required
              className="w-full px-4 py-3.5 rounded-[18px] bg-white border border-[#DCE8FD] text-[15px] font-semibold"
            />

            <div className="ios-card rounded-[20px] p-3.5 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Kwota (zł)"
                  className="px-3.5 py-2.5 rounded-2xl bg-[#F6F7FB] text-base font-bold text-[#111827]"
                />
                <input
                  type="date"
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  className="px-3 py-2.5 rounded-2xl bg-[#F6F7FB] text-xs font-semibold"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {EXPENSE_CATEGORIES.map((c) => (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => setCategory(c.name)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                      category === c.name ? 'bg-[#3B6EF6] text-white' : 'bg-[#F4F6FA] text-[#374151]'
                    }`}
                  >
                    {c.emoji} {c.name}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaidById(user.id)}
                  className={`py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                    paidById === user.id ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-[#F6F7FB] text-[#6B7280]'
                  }`}
                >
                  Płacił(a): {user.avatar_emoji} {user.display_name}
                </button>
                {partner && (
                  <button
                    type="button"
                    onClick={() => setPaidById(partner.id)}
                    className={`py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                      paidById === partner.id ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-[#F6F7FB] text-[#6B7280]'
                    }`}
                  >
                    Płacił(a): {partner.avatar_emoji} {partner.display_name}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {([
                  ['half', 'Po równo 50/50'],
                  ['full_other', 'Dla partnera'],
                  ['personal', 'Prywatny'],
                ] as [SplitMode, string][]).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSplitMode(m)}
                    className={`py-2 rounded-xl text-[11px] font-semibold cursor-pointer ${
                      splitMode === m ? 'bg-[#DCE8FD] text-[#2554D6]' : 'bg-[#F6F7FB] text-[#6B7280]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
