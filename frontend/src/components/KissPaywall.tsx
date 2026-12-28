import { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import { Check, Heart, LogOut, Sparkles, Wifi, WifiOff } from 'lucide-react';
import { paywallApi } from '../lib/api';
import type { KissEvent, User } from '../types';
import type { WsStatus } from '../hooks/useSyncSocket';

interface KissPaywallProps {
  user: User;
  pendingEvent: KissEvent | null;
  justUnlocked: boolean;
  wsStatus: WsStatus;
  onRequested: (event: KissEvent) => void;
  onCancelled: () => void;
  onEnterApp: () => void;
  onLogout: () => void;
}

const BENEFITS = [
  'Nielimitowane planowanie i wszystkie rodzaje list',
  'Wspólny kalendarz i wolne okna',
  'Wspólne listy zakupów na żywo',
  'Biblioteczka, Filmy, Koło losowania i Kalendarz niespodzianek',
  'Całodobowe wsparcie dewelopera',
  'Brak reklam',
];

export function KissPaywall({
  user,
  pendingEvent,
  justUnlocked,
  wsStatus,
  onRequested,
  onCancelled,
  onEnterApp,
  onLogout,
}: KissPaywallProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!justUnlocked) return;
    const colors = ['#3B6EF6', '#EC4899', '#DCE8FD', '#F59E0B', '#8B5CF6'];
    confetti({ particleCount: 95, spread: 80, origin: { y: 0.55 }, colors });
    const t = window.setTimeout(() => {
      confetti({ particleCount: 55, angle: 60, spread: 60, origin: { x: 0.1, y: 0.65 }, colors });
      confetti({ particleCount: 55, angle: 120, spread: 60, origin: { x: 0.9, y: 0.65 }, colors });
    }, 320);
    return () => window.clearTimeout(t);
  }, [justUnlocked]);

  const handlePayClick = async () => {
    setBusy(true);
    setError(null);
    try {
      const event = await paywallApi.requestKiss('paywall', 'Pierwsze odblokowanie TwoDo Premium 💋');
      onRequested(event);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się wysłać płatności.');
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    if (!pendingEvent) return;
    setBusy(true);
    try {
      await paywallApi.cancelKiss(pendingEvent.id);
      onCancelled();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh planaway-bg flex flex-col items-center justify-center px-5 py-8 pt-safe pb-safe relative overflow-hidden">
      <div className="w-full max-w-md flex items-center justify-between mb-4">
        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full ios-glass text-xs font-semibold text-[#374151]">
          {wsStatus === 'connected' ? (
            <>
              <Wifi className="w-3.5 h-3.5 text-[#3B6EF6]" />
              <span>Połączono na żywo</span>
            </>
          ) : (
            <>
              <WifiOff className="w-3.5 h-3.5 text-amber-500" />
              <span>Łączenie...</span>
            </>
          )}
        </div>

        <button
          onClick={onLogout}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full ios-glass text-xs font-semibold text-[#6B7280] hover:text-[#111827] cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Wyloguj
        </button>
      </div>

      {justUnlocked ? (
        <div className="w-full max-w-md ios-card rounded-[34px] p-7 text-center animate-fade-up space-y-5">
          <div className="mx-auto w-24 h-24 rounded-full bg-[#EBF2FF] flex items-center justify-center">
            <span className="text-5xl animate-heartbeat">💖</span>
          </div>

          <div className="space-y-2">
            <p className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#DCE8FD] text-[#2554D6] text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              DOSTĘP DOŻYWOTNI AKTYWNY
            </p>
            <h1 className="text-2xl font-bold text-[#111827]">Płatność zakończona sukcesem!</h1>
            <p className="text-base font-semibold text-[#3B6EF6]">Witamy w Premium, {user.display_name}!</p>
            <p className="text-sm text-[#6B7280] leading-relaxed">
              Deweloper dziękuje za wsparcie projektu. Status zapisano na stałe — nigdy więcej nie zobaczysz tego ekranu.
            </p>
          </div>

          <button
            onClick={onEnterApp}
            className="w-full py-4 rounded-full bg-[#3B6EF6] text-white font-semibold text-base shadow-lg shadow-[#3B6EF6]/30 hover:bg-[#2E5CE0] transition-all cursor-pointer"
          >
            Zaczynamy planować ✨
          </button>
        </div>
      ) : pendingEvent ? (
        <div className="w-full max-w-md ios-card rounded-[34px] p-7 text-center animate-fade-up space-y-6">
          <div className="relative mx-auto w-28 h-28 flex items-center justify-center">
            <div className="absolute inset-0 rounded-full bg-[#FCE8EE] animate-ping" />
            <div className="relative w-24 h-24 rounded-full bg-[#E5537A] flex items-center justify-center shadow-xl shadow-[#E5537A]/30">
              <Heart className="w-12 h-12 text-white fill-white animate-heartbeat" />
            </div>
          </div>

          <div className="space-y-2">
            <h2 className="text-xl font-bold text-[#111827]">
              ⏳ Oczekiwanie na potwierdzenie płatności przez dewelopera...
            </h2>
            <p className="text-sm text-[#6B7280] leading-relaxed">
              Na telefonie dewelopera pojawiło się powiadomienie. Przekaż płatność osobiście, a ekran odblokuje się automatycznie! 💋
            </p>
          </div>

          <div className="rounded-2xl bg-[#F4F6FA] p-3.5 text-xs font-medium text-[#6B7280]">
            Nie musisz odświeżać strony — czekamy na kliknięcie{' '}
            <span className="font-bold text-[#3B6EF6]">„✅ Otrzymano buziaka”</span>.
          </div>

          <button
            onClick={handleCancel}
            disabled={busy}
            className="text-xs font-semibold text-[#9CA3AF] hover:text-[#111827] underline underline-offset-4 cursor-pointer"
          >
            Anuluj i wróć do oferty
          </button>
        </div>
      ) : (
        <div className="w-full max-w-md ios-card rounded-[34px] p-6 sm:p-7 animate-fade-up space-y-5">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#EBF2FF] text-[#3B6EF6] text-xs font-bold tracking-wide">
              <span>💕</span>
              <span>TWODO PREMIUM</span>
            </div>
            <h1 className="text-3xl font-bold text-[#111827] tracking-tight">Odblokuj Premium</h1>
            <p className="text-sm text-[#6B7280]">
              Hej {user.avatar_emoji} <span className="font-semibold text-[#111827]">{user.display_name}</span>! Uzyskaj dożywotni dostęp do wszystkich funkcji aplikacji.
            </p>
          </div>

          <div className="rounded-[24px] bg-[#F6F7FB] p-4 space-y-2.5">
            {BENEFITS.map((benefit) => (
              <div key={benefit} className="flex items-center gap-3">
                <div className="w-6 h-6 rounded-full bg-[#DCE8FD] text-[#3B6EF6] flex items-center justify-center shrink-0">
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                </div>
                <span className="text-sm font-medium text-[#1F2937]">{benefit}</span>
              </div>
            ))}
          </div>

          <div className="rounded-[26px] bg-gradient-to-br from-[#EEF4FF] to-[#FCE8EE]/70 border border-[#DCE8FD] p-5 text-center space-y-1">
            <div className="flex items-baseline justify-center gap-3 flex-wrap">
              <span className="text-lg font-semibold text-[#9CA3AF] line-through decoration-2">
                199,99 zł
              </span>
              <span className="text-xl text-[#3B6EF6] font-bold">→</span>
              <span className="font-editorial italic text-4xl font-bold text-[#E5537A]">
                1 buziak 💋
              </span>
            </div>
            <p className="text-xs font-medium text-[#6B7280]">
              Płatność jednorazowa. Dostęp dożywotni.
            </p>
          </div>

          {error && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-600 text-center">
              {error}
            </div>
          )}

          <div className="space-y-2.5">
            <button
              onClick={handlePayClick}
              disabled={busy}
              className="w-full py-4 rounded-full bg-[#3B6EF6] text-white font-semibold text-base shadow-lg shadow-[#3B6EF6]/30 hover:bg-[#2E5CE0] active:scale-[0.99] transition-all disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'Wysyłanie żądania...' : '💋 Przejdź do płatności'}
            </button>
            <p className="text-center text-xs font-medium text-[#9CA3AF]">
              Akceptujemy wyłącznie płatności osobiste.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
