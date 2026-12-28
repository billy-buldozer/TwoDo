import { useState } from 'react';
import confetti from 'canvas-confetti';
import { CheckCircle2, Heart, X } from 'lucide-react';
import { paywallApi } from '../lib/api';
import type { KissEvent } from '../types';

interface DeveloperKissBannerProps {
  event: KissEvent;
  partnerName: string;
  partnerEmoji: string;
  onApproved: (kissCount: number) => void;
  onDismiss: () => void;
}

export function DeveloperKissBanner({
  event,
  partnerName,
  partnerEmoji,
  onApproved,
  onDismiss,
}: DeveloperKissBannerProps) {
  const [busy, setBusy] = useState(false);

  const handleApprove = async () => {
    setBusy(true);
    try {
      const status = await paywallApi.approveKiss(event.id);
      confetti({
        particleCount: 70,
        spread: 65,
        origin: { y: 0.35 },
        colors: ['#3B6EF6', '#EC4899', '#DCE8FD', '#10B981'],
      });
      onApproved(status.kiss_count);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-5 bg-black/35 backdrop-blur-sm animate-fade-up">
      <div className="w-full max-w-sm ios-card rounded-[32px] p-6 text-center space-y-5 relative shadow-2xl">
        <button
          onClick={onDismiss}
          aria-label="Zamknij"
          className="absolute right-4 top-4 ios-circle-btn"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="mx-auto w-20 h-20 rounded-full bg-[#FCE8EE] flex items-center justify-center">
          <Heart className="w-10 h-10 text-[#E5537A] fill-[#E5537A] animate-heartbeat" />
        </div>

        <div className="space-y-1.5">
          <p className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EBF2FF] text-[#3B6EF6] text-[11px] font-bold uppercase tracking-wider">
            Nowa transakcja osobista 💋
          </p>
          <h2 className="text-xl font-bold text-[#111827]">
            {partnerEmoji} {partnerName} wysyła buziaka!
          </h2>
          <p className="text-sm text-[#6B7280]">
            {event.kind === 'paywall'
              ? 'Oczekuje na potwierdzenie, aby odblokować TwoDo Premium.'
              : 'Dodatkowy buziak wsparcia dla dewelopera z ustawień!'}
          </p>
        </div>

        <button
          onClick={handleApprove}
          disabled={busy}
          className="w-full py-4 rounded-full bg-[#3B6EF6] text-white font-semibold text-base shadow-lg shadow-[#3B6EF6]/30 hover:bg-[#2E5CE0] active:scale-[0.99] transition-all disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
        >
          <CheckCircle2 className="w-5 h-5" />
          {busy ? 'Potwierdzanie...' : '✅ Otrzymano buziaka'}
        </button>
      </div>
    </div>
  );
}
