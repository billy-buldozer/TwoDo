import { useCallback, useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import { AppShell } from './components/AppShell';
import { DeveloperKissBanner } from './components/DeveloperKissBanner';
import { KissPaywall } from './components/KissPaywall';
import { LoginScreen } from './components/LoginScreen';
import { useSyncSocket } from './hooks/useSyncSocket';
import { authApi } from './lib/api';
import type { CoupleSettings, KissEvent, MeResponse, User, WsMessage } from './types';

export function App() {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [booting, setBooting] = useState(true);
  const [justUnlocked, setJustUnlocked] = useState(false);
  const [dismissedDevEventId, setDismissedDevEventId] = useState<number | null>(null);
  const [syncVersion, setSyncVersion] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => {
    authApi
      .me()
      .then((data) => setMe(data))
      .catch(() => setMe(null))
      .finally(() => setBooting(false));
  }, []);

  const handleWsMessage = useCallback(
    (msg: WsMessage) => {
      if (msg.type === 'presence.updated' && msg.payload) {
        const ids = (msg.payload.online_user_ids as number[]) ?? [];
        setMe((prev) => (prev ? { ...prev, online_user_ids: ids } : prev));
      }

      if (msg.type === 'profile.updated' && msg.payload) {
        const updated = msg.payload as unknown as User;
        setMe((prev) => {
          if (!prev) return prev;
          if (prev.user.id === updated.id) return { ...prev, user: updated };
          if (prev.partner?.id === updated.id) return { ...prev, partner: updated };
          return prev;
        });
      }

      if (msg.type === 'couple.updated' && msg.payload) {
        const couple = msg.payload as unknown as CoupleSettings;
        setMe((prev) => (prev ? { ...prev, couple } : prev));
      }

      if (
        msg.type === 'tasks.changed' ||
        msg.type === 'groceries.changed' ||
        msg.type === 'calendar.changed' ||
        msg.type === 'habits.changed' ||
        msg.type === 'pwr.changed' ||
        msg.type === 'collections.changed' ||
        msg.type === 'lists.changed'
      ) {
        setSyncVersion((v) => v + 1);
      }

      if (msg.type === 'kiss.requested' && msg.payload) {
        const event = msg.payload.event as KissEvent;
        setDismissedDevEventId(null);
        setMe((prev) => (prev ? { ...prev, pending_kiss_event: event } : prev));
      }

      if (msg.type === 'kiss.cancelled') {
        const isReset = Boolean(msg.payload?.reset);
        setMe((prev) =>
          prev
            ? {
                ...prev,
                pending_kiss_event: null,
                user:
                  isReset && prev.user.role === 'partner'
                    ? { ...prev.user, premium_unlocked: false, kiss_payment_status: 'none' }
                    : prev.user.premium_unlocked
                      ? prev.user
                      : { ...prev.user, kiss_payment_status: 'none' },
              }
            : prev,
        );
      }

      if (msg.type === 'kiss.approved' && msg.payload) {
        const kissCount = Number(msg.payload.kiss_count ?? 1);
        const event = msg.payload.event as KissEvent | undefined;
        setMe((prev) => {
          if (!prev) return prev;
          const wasLocked = prev.user.role === 'partner' && !prev.user.premium_unlocked;
          if (wasLocked) {
            setJustUnlocked(true);
          } else if (event?.kind === 'support') {
            confetti({
              particleCount: 60,
              spread: 70,
              origin: { y: 0.6 },
              colors: ['#E67A89', '#F8DCE0', '#FBF0CC', '#DCECE0'],
            });
            showToast('💖 Deweloper potwierdził buziaka! Dziękujemy za wsparcie!');
          }
          return {
            ...prev,
            pending_kiss_event: null,
            user: {
              ...prev.user,
              premium_unlocked: true,
              kiss_payment_status: 'approved',
              kiss_count: kissCount,
            },
            partner: prev.partner
              ? {
                  ...prev.partner,
                  premium_unlocked: true,
                  kiss_payment_status: 'approved',
                  kiss_count: kissCount,
                }
              : null,
          };
        });
      }
    },
    [showToast],
  );

  const wsStatus = useSyncSocket(Boolean(me), handleWsMessage);

  const handleLogout = async () => {
    await authApi.logout();
    setMe(null);
    setJustUnlocked(false);
  };

  if (booting) {
    return (
      <div className="min-h-dvh planaway-bg flex items-center justify-center">
        <div className="glass-card rounded-[28px] px-7 py-5 text-center space-y-1">
          <p className="text-2xl animate-heartbeat">💕</p>
          <p className="text-sm font-extrabold text-[#6E655E]">Ładowanie TwoDo...</p>
        </div>
      </div>
    );
  }

  if (!me) {
    return <LoginScreen onSuccess={(data) => setMe(data)} />;
  }

  // Partner sees the One-Kiss Paywall until developer approves (or while viewing celebration)
  const shouldShowPaywall =
    me.user.role === 'partner' && (!me.user.premium_unlocked || justUnlocked);

  if (shouldShowPaywall) {
    return (
      <KissPaywall
        user={me.user}
        pendingEvent={me.pending_kiss_event}
        justUnlocked={justUnlocked}
        wsStatus={wsStatus}
        onRequested={(event) =>
          setMe((prev) =>
            prev
              ? {
                  ...prev,
                  pending_kiss_event: event,
                  user: { ...prev.user, kiss_payment_status: 'pending' },
                }
              : prev,
          )
        }
        onCancelled={() =>
          setMe((prev) =>
            prev
              ? {
                  ...prev,
                  pending_kiss_event: null,
                  user: { ...prev.user, kiss_payment_status: 'none' },
                }
              : prev,
          )
        }
        onEnterApp={() => setJustUnlocked(false)}
        onLogout={handleLogout}
      />
    );
  }

  const showDeveloperKissModal =
    me.user.role === 'developer' &&
    me.pending_kiss_event !== null &&
    me.pending_kiss_event.status === 'pending' &&
    me.pending_kiss_event.id !== dismissedDevEventId;

  return (
    <>
      {toast && (
        <div className="fixed top-4 inset-x-4 z-50 flex justify-center pointer-events-none">
          <div className="glass-card rounded-full px-5 py-2.5 text-xs font-extrabold text-[#A43B4B] shadow-lg animate-fade-up">
            {toast}
          </div>
        </div>
      )}

      {showDeveloperKissModal && me.pending_kiss_event && (
        <DeveloperKissBanner
          event={me.pending_kiss_event}
          partnerName={me.partner?.display_name ?? 'Kochanie'}
          partnerEmoji={me.partner?.avatar_emoji ?? '🐰'}
          onApproved={(kissCount) => {
            setMe((prev) =>
              prev
                ? {
                    ...prev,
                    pending_kiss_event: null,
                    user: { ...prev.user, kiss_count: kissCount },
                    partner: prev.partner
                      ? { ...prev.partner, premium_unlocked: true, kiss_count: kissCount }
                      : null,
                  }
                : prev,
            );
            showToast('💖 Zatwierdzono buziaka! Premium odblokowane na jej ekranie!');
          }}
          onDismiss={() => setDismissedDevEventId(me.pending_kiss_event?.id ?? null)}
        />
      )}

      <AppShell
        me={me}
        wsStatus={wsStatus}
        syncVersion={syncVersion}
        supportPending={
          me.pending_kiss_event?.kind === 'support' && me.pending_kiss_event.status === 'pending'
            ? me.pending_kiss_event
            : null
        }
        onSupportRequested={(event) =>
          setMe((prev) => (prev ? { ...prev, pending_kiss_event: event } : prev))
        }
        onMeUpdated={(updater) => setMe((prev) => (prev ? updater(prev) : prev))}
        onLogout={handleLogout}
      />
    </>
  );
}

export default App;
