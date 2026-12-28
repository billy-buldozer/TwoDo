import { useMemo, useState, type FormEvent } from 'react';
import { Check, ChevronLeft, ChevronRight, MoreHorizontal, Trash2, X } from 'lucide-react';
import { questionsApi } from '../lib/api';
import type { QuestionItem, User } from '../types';
import { BottomSearchFab, ViewHeader } from './PlanawayUI';

interface QuestionsViewProps {
  listId?: number;
  listTitle?: string;
  questions: QuestionItem[];
  user: User;
  partner: User | null;
  onRefresh: () => void;
  onBack: () => void;
  onEditList?: () => void;
}

export function QuestionsView({ listId, listTitle, questions, user, partner, onRefresh, onBack, onEditList }: QuestionsViewProps) {
  const [mode, setMode] = useState<'list' | 'cards'>('list');
  const [cardIndex, setCardIndex] = useState(0);
  const [search, setSearch] = useState('');

  // Answer modal
  const [answering, setAnswering] = useState<QuestionItem | null>(null);
  const [answerText, setAnswerText] = useState('');

  // Create question modal
  const [showCreate, setShowCreate] = useState(false);
  const [newPrompt, setNewPrompt] = useState('');
  const [newCategory, setNewCategory] = useState('Dla nas');

  const filtered = useMemo(() => {
    if (!search.trim()) return questions;
    return questions.filter((q) => q.prompt.toLowerCase().includes(search.trim().toLowerCase()));
  }, [questions, search]);

  const answeredCount = questions.filter((q) => Boolean(q.answers[String(user.id)]?.text)).length;
  const pct = questions.length ? Math.round((answeredCount / questions.length) * 100) : 0;

  const openAnswer = (q: QuestionItem) => {
    setAnswering(q);
    setAnswerText(q.answers[String(user.id)]?.text ?? '');
  };

  const handleSaveAnswer = async (e: FormEvent) => {
    e.preventDefault();
    if (!answering) return;
    await questionsApi.answer(answering.id, answerText);
    setAnswering(null);
    onRefresh();
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!newPrompt.trim()) return;
    await questionsApi.create({
      prompt: newPrompt.trim(),
      category: newCategory,
      visibility: 'shared',
      list_id: listId ?? null,
    });
    setNewPrompt('');
    setShowCreate(false);
    onRefresh();
  };

  const currentCard = filtered[cardIndex] ?? filtered[0] ?? null;

  return (
    <div className="space-y-4 pb-20 animate-fade-up">
      <ViewHeader
        title={listTitle || 'Pytania'}
        onBack={onBack}
        right={
          onEditList ? (
            <button onClick={onEditList} className="ios-circle-btn" title="Ustawienia listy">
              <MoreHorizontal className="w-5 h-5" />
            </button>
          ) : undefined
        }
      />

      {/* Planaway Segmented Toggle: All Questions | Cards (matches IMG_4292) */}
      <div className="p-1 rounded-full bg-[#EBEEF5] grid grid-cols-2 gap-1">
        <button
          onClick={() => setMode('list')}
          className={`py-2 rounded-full text-xs font-semibold cursor-pointer ${
            mode === 'list' ? 'bg-white text-[#111827] shadow-sm' : 'text-[#6B7280]'
          }`}
        >
          Wszystkie pytania
        </button>
        <button
          onClick={() => setMode('cards')}
          className={`py-2 rounded-full text-xs font-semibold cursor-pointer ${
            mode === 'cards' ? 'bg-white text-[#111827] shadow-sm' : 'text-[#6B7280]'
          }`}
        >
          Karty
        </button>
      </div>

      {mode === 'list' ? (
        <>
          {/* Planaway "9 of 20 answered · 45%" Dot Grid Card (matches IMG_4292) */}
          <div className="ios-inset rounded-[24px] p-4 space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-base font-bold text-[#111827]">
                  {answeredCount} z {questions.length} odpowiedzianych
                </p>
                <p className="text-xs text-[#6B7280]">Kliknij pytanie, aby zapisać swoją odpowiedź</p>
              </div>
              <span className="text-xl font-extrabold text-[#3B6EF6]">{pct}%</span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {questions.map((q) => {
                const done = Boolean(q.answers[String(user.id)]?.text);
                return (
                  <button
                    key={q.id}
                    onClick={() => openAnswer(q)}
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold cursor-pointer transition-transform hover:scale-105 ${
                      done ? 'bg-[#3B6EF6] text-white' : 'bg-[#E5EAF4] text-[#8E95A5]'
                    }`}
                  >
                    {done ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : '?'}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Numbered Questions List */}
          <div className="space-y-2.5">
            {filtered.map((q, idx) => {
              const myAns = q.answers[String(user.id)];
              const partnerAns = partner ? q.answers[String(partner.id)] : undefined;
              return (
                <button
                  key={q.id}
                  onClick={() => openAnswer(q)}
                  className="w-full ios-card rounded-[20px] p-4 text-left flex items-start gap-3 hover:border-[#C5DAFC] transition-colors cursor-pointer"
                >
                  <span
                    className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                      myAns ? 'bg-[#3B6EF6] text-white' : 'bg-[#E5EAF4] text-[#6B7280]'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <div className="flex-1 min-w-0 space-y-1">
                    <p className="text-[14px] font-bold text-[#111827] leading-snug">{q.prompt}</p>
                    {myAns ? (
                      <p className="text-xs text-[#4B5563] line-clamp-2">
                        {user.avatar_emoji} {myAns.text}
                      </p>
                    ) : (
                      <p className="text-xs text-[#9CA3AF]">Kliknij, aby odpowiedzieć</p>
                    )}
                    {partnerAns && (
                      <p className="text-xs text-[#3B6EF6] line-clamp-2 pt-0.5">
                        {partnerAns.emoji} {partnerAns.author}: {partnerAns.text}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </>
      ) : (
        /* CARDS MODE (matches IMG_4292 right screen) */
        currentCard && (
          <div className="space-y-4">
            <div className="flex items-center justify-between px-2">
              <button
                onClick={() => setCardIndex((i) => (i > 0 ? i - 1 : filtered.length - 1))}
                className="ios-circle-btn"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-semibold text-[#6B7280]">
                {cardIndex + 1} z {filtered.length}
              </span>
              <button
                onClick={() => setCardIndex((i) => (i + 1) % filtered.length)}
                className="ios-circle-btn"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="ios-card rounded-[28px] p-6 space-y-4 min-h-[300px] flex flex-col justify-between">
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#3B6EF6]">
                  Pytanie {cardIndex + 1} z {filtered.length} • {currentCard.category}
                </p>
                <h2 className="text-xl font-bold text-[#111827] leading-snug">{currentCard.prompt}</h2>
              </div>

              <div className="space-y-3 py-2">
                {currentCard.answers[String(user.id)] ? (
                  <div className="p-3.5 rounded-2xl bg-[#F6F7FB]">
                    <p className="text-[11px] font-semibold text-[#6B7280] mb-1">
                      {user.avatar_emoji} Twoja odpowiedź
                    </p>
                    <p className="font-editorial text-[16px] text-[#111827] leading-relaxed">
                      {currentCard.answers[String(user.id)].text}
                    </p>
                  </div>
                ) : null}

                {partner && currentCard.answers[String(partner.id)] ? (
                  <div className="p-3.5 rounded-2xl bg-[#EBF2FF]">
                    <p className="text-[11px] font-semibold text-[#2554D6] mb-1">
                      {partner.avatar_emoji} {partner.display_name}
                    </p>
                    <p className="font-editorial text-[16px] text-[#111827] leading-relaxed">
                      {currentCard.answers[String(partner.id)].text}
                    </p>
                  </div>
                ) : null}
              </div>

              <button
                onClick={() => openAnswer(currentCard)}
                className="w-full py-3 rounded-full bg-[#3B6EF6] text-white text-sm font-semibold shadow-md cursor-pointer"
              >
                {currentCard.answers[String(user.id)] ? 'Edytuj swoją odpowiedź' : 'Odpowiedz na to pytanie'}
              </button>
            </div>
          </div>
        )
      )}

      <BottomSearchFab
        query={search}
        onQueryChange={setSearch}
        placeholder="Szukaj pytań..."
        onAdd={() => setShowCreate(true)}
      />

      {/* ANSWER MODAL */}
      {answering && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={handleSaveAnswer}
            className="w-full max-w-md rounded-[30px] bg-white p-5 space-y-4 shadow-2xl animate-fade-up"
          >
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => setAnswering(null)} className="ios-circle-btn">
                <X className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await questionsApi.remove(answering.id);
                    setAnswering(null);
                    onRefresh();
                  }}
                  className="ios-circle-btn text-rose-500"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  type="submit"
                  className="w-9 h-9 rounded-full bg-[#3B6EF6] text-white flex items-center justify-center shadow-md cursor-pointer"
                >
                  <Check className="w-4 h-4 stroke-[2.5]" />
                </button>
              </div>
            </div>

            <h3 className="text-lg font-bold text-[#111827] leading-snug">{answering.prompt}</h3>

            <textarea
              value={answerText}
              onChange={(e) => setAnswerText(e.target.value)}
              rows={6}
              placeholder="Napisz swoją szczerą odpowiedź..."
              className="w-full rounded-2xl bg-[#F6F7FB] p-4 font-editorial text-base text-[#111827] focus:outline-none"
            />
          </form>
        </div>
      )}

      {/* ADD CUSTOM QUESTION MODAL */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-md rounded-[30px] bg-[#F6F7FB] p-4 space-y-3.5 shadow-2xl animate-fade-up"
          >
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => setShowCreate(false)} className="ios-circle-btn">
                <X className="w-4 h-4" />
              </button>
              <h3 className="text-[16px] font-bold text-[#111827]">Nowe pytanie</h3>
              <button
                type="submit"
                className="w-9 h-9 rounded-full bg-[#3B6EF6] text-white flex items-center justify-center shadow-md cursor-pointer"
              >
                <Check className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>

            <textarea
              value={newPrompt}
              onChange={(e) => setNewPrompt(e.target.value)}
              rows={3}
              required
              placeholder="Wpisz pytanie dla Was dwojga..."
              className="w-full rounded-[18px] bg-white border border-[#DCE8FD] p-3.5 text-sm font-semibold"
            />
            <input
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              placeholder="Kategoria (np. Dla nas, Marzenia, Randki)"
              className="w-full rounded-[18px] bg-white px-4 py-2.5 text-xs font-semibold"
            />
          </form>
        </div>
      )}
    </div>
  );
}
