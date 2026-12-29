import { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Bell,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Heart,
  Home,
  LogOut,
  Moon,
  Paintbrush,
  Plus,
  RefreshCw,
  Sun,
  Sunrise,
  X,
} from 'lucide-react';
import { authApi, paywallApi, preferencesApi, pushApi } from '../lib/api';
import { pluralPl } from '../lib/pastels';
import { applyGlobalTheme, THEME_PRESETS } from '../lib/theme';
import type {
  AppearanceMode,
  CoupleSettings,
  KissEvent,
  MeResponse,
  User,
  UserPreferences,
} from '../types';

interface SettingsModalProps {
  me: MeResponse;
  prefs: UserPreferences;
  supportPending: KissEvent | null;
  onPrefsChanged: (next: UserPreferences) => void;
  onMeUpdated: (updater: (prev: MeResponse) => MeResponse) => void;
  onSupportRequested: (event: KissEvent) => void;
  onLogout: () => void;
  onClose: () => void;
}

export function SettingsModal({
  me,
  prefs,
  supportPending,
  onPrefsChanged,
  onMeUpdated,
  onSupportRequested,
  onLogout,
  onClose,
}: SettingsModalProps) {
  const [screen, setScreen] = useState<'main' | 'theme'>('main');
  const [notifStatus, setNotifStatus] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
  );
  const [pushDevices, setPushDevices] = useState<number>(0);
  const [pushMsg, setPushMsg] = useState<string | null>(null);
  const [pushBusy, setPushBusy] = useState(false);

  useEffect(() => {
    pushApi
      .status()
      .then((res) => setPushDevices(res.subscribed_devices))
      .catch(() => {});
  }, []);

  // Profile & couple settings
  const [displayName, setDisplayName] = useState(me.user.display_name);
  const [avatarEmoji, setAvatarEmoji] = useState(me.user.avatar_emoji);
  const [relationshipDate, setRelationshipDate] = useState(me.couple.relationship_start_date);
  const [pwrStart, setPwrStart] = useState(me.couple.pwr_semester_start);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [supportBusy, setSupportBusy] = useState(false);
  const [resetMsg, setResetMsg] = useState<string | null>(null);

  const patchPrefs = async (patch: Partial<Omit<UserPreferences, 'user_id'>>) => {
    const optimistic: UserPreferences = { ...prefs, ...patch };
    onPrefsChanged(optimistic);
    applyGlobalTheme(optimistic.theme_color, optimistic.appearance);
    try {
      const saved = await preferencesApi.update(patch);
      onPrefsChanged(saved);
    } catch {
      // keep optimistic UI
    }
  };

  const handleAddCustomColor = (hex: string) => {
    const nextCustom = Array.from(new Set([...(prefs.custom_colors ?? []), hex])).slice(-10);
    patchPrefs({ theme_color: hex, custom_colors: nextCustom });
  };

  const urlBase64ToUint8Array = (base64String: string) => {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
    return outputArray;
  };

  const handleRequestNotifications = async () => {
    setPushBusy(true);
    setPushMsg(null);
    try {
      if (typeof Notification === 'undefined' || !('serviceWorker' in navigator)) {
        setNotifStatus('unsupported');
        setPushMsg('Na iPhonie dodaj najpierw TwoDo do Ekranu Głównego (Udostępnij → Dodaj do ekranu początkowego).');
        return;
      }
      const perm = await Notification.requestPermission();
      setNotifStatus(perm);
      if (perm !== 'granted') {
        setPushMsg('Brak zgody na powiadomienia.');
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      if (!('pushManager' in reg)) {
        setPushMsg('Przeglądarka nie obsługuje Web Push w tym trybie — otwórz z Ekranu Głównego.');
        return;
      }
      const { public_key } = await pushApi.getVapidKey();
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(public_key),
        });
      }
      const json = sub.toJSON();
      if (json.endpoint && json.keys?.p256dh && json.keys?.auth) {
        await pushApi.subscribe({
          endpoint: json.endpoint,
          p256dh: json.keys.p256dh,
          auth: json.keys.auth,
          user_agent: navigator.userAgent.slice(0, 200),
        });
        const st = await pushApi.status();
        setPushDevices(st.subscribed_devices);
        setPushMsg('Web Push aktywny na tym urządzeniu! 🔔');
      }
    } catch (err) {
      setPushMsg(err instanceof Error ? err.message : 'Nie udało się włączyć powiadomień.');
    } finally {
      setPushBusy(false);
    }
  };

  const handleTestPush = async () => {
    setPushBusy(true);
    setPushMsg(null);
    try {
      const res = await pushApi.test();
      if (res.sent > 0) {
        setPushMsg(`Wysłano testowe powiadomienie na ${pluralPl(res.sent, 'urządzenie', 'urządzenia', 'urządzeń')}! 🔔`);
      } else if ((res.total ?? 0) === 0) {
        setPushDevices(0);
        setPushMsg('Najpierw kliknij „Uprawnienia powiadomień” powyżej.');
      } else {
        const st = await pushApi.status().catch(() => null);
        if (st) setPushDevices(st.subscribed_devices);
        setPushMsg(res.errors?.[0] || 'Nie udało się wysłać powiadomienia — spróbuj ponownie włączyć uprawnienia.');
      }
    } catch (err) {
      setPushMsg(err instanceof Error ? err.message : 'Błąd podczas wysyłania testowego powiadomienia.');
    } finally {
      setPushBusy(false);
    }
  };

  const handleSaveProfile = async () => {
    setSavingProfile(true);
    try {
      const updatedUser: User = await authApi.updateProfile({
        display_name: displayName,
        avatar_emoji: avatarEmoji,
      });
      const updatedCouple: CoupleSettings = await authApi.updateCouple({
        relationship_start_date: relationshipDate,
        pwr_semester_start: pwrStart,
      });
      onMeUpdated((prev) => ({ ...prev, user: updatedUser, couple: updatedCouple }));
      setSavedToast('Zapisano profil i daty ✓');
      window.setTimeout(() => setSavedToast(null), 2500);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSupportKiss = async () => {
    setSupportBusy(true);
    try {
      const event = await paywallApi.requestKiss('support', 'Dodatkowy buziak wsparcia! 💋');
      onSupportRequested(event);
      confetti({
        particleCount: 50,
        spread: 60,
        origin: { y: 0.7 },
        colors: [prefs.theme_color, '#EC4899', '#F59E0B'],
      });
    } finally {
      setSupportBusy(false);
    }
  };

  const allThemeColors = [
    ...THEME_PRESETS,
    ...(prefs.custom_colors ?? [])
      .filter((c) => !THEME_PRESETS.some((p) => p.hex.toLowerCase() === c.toLowerCase()))
      .map((hex, i) => ({ id: `custom-${i}`, name: hex.toUpperCase(), hex })),
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-3">
      <div className="w-full max-w-lg h-[92dvh] sm:h-[88dvh] rounded-t-[34px] sm:rounded-[34px] bg-[#F6F7FB] flex flex-col overflow-hidden shadow-2xl animate-fade-up">
        {screen === 'theme' ? (
          /* ─── THEME SCREEN (exact match to Screenshot 1 + full free presets + dark/tinted!) ─── */
          <>
            <div className="px-5 pt-4 pb-3 flex items-center justify-between">
              <button onClick={() => setScreen('main')} className="ios-circle-btn" aria-label="Wróć">
                <ChevronLeft className="w-5 h-5" />
              </button>
              <h2 className="text-[18px] font-bold text-[#111827]">Motyw</h2>
              <div className="w-10" />
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
              {/* Concentric Halo Swatches Grid (Screenshot 1!) */}
              <div className="space-y-3">
                <p className="text-xs font-semibold text-[#6B7280] px-1">Kolor akcentu</p>
                <div className="ios-card rounded-[28px] p-5 grid grid-cols-4 gap-4">
                  {allThemeColors.map((preset) => {
                    const active = prefs.theme_color.toLowerCase() === preset.hex.toLowerCase();
                    return (
                      <button
                        key={preset.id}
                        onClick={() => patchPrefs({ theme_color: preset.hex })}
                        className="flex flex-col items-center gap-1.5 cursor-pointer group"
                      >
                        <span
                          className={`w-14 h-14 rounded-full flex items-center justify-center transition-all ${
                            active ? 'ring-[2.5px] scale-105' : 'group-hover:scale-105'
                          }`}
                          style={{
                            backgroundColor: `${preset.hex}20`,
                            ['--tw-ring-color' as string]: preset.hex,
                          }}
                        >
                          <span
                            className="w-9 h-9 rounded-full flex items-center justify-center"
                            style={{ backgroundColor: `${preset.hex}33` }}
                          >
                            <span
                              className="w-6 h-6 rounded-full shadow-xs"
                              style={{ backgroundColor: preset.hex }}
                            />
                          </span>
                        </span>
                        <span className="text-[10px] font-semibold text-[#6B7280] truncate max-w-[68px]">
                          {preset.name}
                        </span>
                      </button>
                    );
                  })}

                  {/* Dashed + Custom Color Picker */}
                  <label className="flex flex-col items-center gap-1.5 cursor-pointer">
                    <span className="w-14 h-14 rounded-full border-2 border-dashed border-slate-300 flex items-center justify-center text-[#6B7280] hover:border-[#3B6EF6] relative overflow-hidden">
                      <Plus className="w-5 h-5" />
                      <input
                        type="color"
                        value={prefs.theme_color}
                        onChange={(e) => handleAddCustomColor(e.target.value)}
                        className="absolute inset-0 opacity-0 cursor-pointer"
                      />
                    </span>
                    <span className="text-[10px] font-semibold text-[#6B7280]">Własny</span>
                  </label>
                </div>
              </div>

              {/* Background Appearance Mode */}
              <div className="space-y-3">
                <p className="text-xs font-semibold text-[#6B7280] px-1">Wygląd tła</p>
                <div className="grid grid-cols-3 gap-2.5">
                  {([
                    { id: 'light', label: 'Jasny', icon: Sun },
                    { id: 'tinted', label: 'Kolorowy', icon: Paintbrush },
                    { id: 'dark', label: 'Ciemny', icon: Moon },
                  ] as { id: AppearanceMode; label: string; icon: typeof Sun }[]).map((opt) => {
                    const Icon = opt.icon;
                    const active = prefs.appearance === opt.id;
                    return (
                      <button
                        key={opt.id}
                        onClick={() => patchPrefs({ appearance: opt.id })}
                        className={`rounded-[22px] p-4 flex flex-col items-center gap-2 border-2 transition-all cursor-pointer ${
                          active
                            ? 'bg-[#DCE8FD] border-[#3B6EF6] text-[#2554D6]'
                            : 'ios-card border-transparent text-[#6B7280]'
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                        <span className="text-xs font-bold">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        ) : (
          /* ─── MAIN SETTINGS SCREEN (exact match to Screenshot 2, NO paid options!) ─── */
          <>
            <div className="px-5 pt-4 pb-2 space-y-2">
              <button onClick={onClose} className="ios-circle-btn" aria-label="Zamknij">
                <X className="w-5 h-5" />
              </button>
              <h2 className="text-[32px] font-bold text-[#111827] tracking-tight leading-none pt-1">
                Ustawienia
              </h2>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-3 space-y-5 pb-10">
              {/* PREFERENCES GROUP (Screenshot 2) */}
              <section className="space-y-2">
                <p className="text-xs font-semibold text-[#8E95A5] px-2">Preferencje</p>
                <div className="ios-card rounded-[26px] divide-y divide-slate-100 overflow-hidden">
                  {/* Theme */}
                  <button
                    onClick={() => setScreen('theme')}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F8F9FC] cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <Paintbrush className="w-5 h-5 text-[#3B6EF6]" />
                      <span className="text-[15px] font-medium text-[#111827]">Motyw i kolory</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className="w-5 h-5 rounded-full border-2 border-white shadow-xs"
                        style={{ backgroundColor: prefs.theme_color }}
                      />
                      <ChevronRight className="w-4 h-4 text-[#9CA3AF]" />
                    </div>
                  </button>

                  {/* Home Layout */}
                  <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Home className="w-5 h-5 text-[#3B6EF6]" />
                      <span className="text-[15px] font-medium text-[#111827]">Układ ekranu głównego</span>
                    </div>
                    <select
                      value={prefs.home_layout}
                      onChange={(e) => patchPrefs({ home_layout: e.target.value as 'list' | 'grid' })}
                      className="text-sm font-semibold text-[#3B6EF6] bg-transparent focus:outline-none cursor-pointer"
                    >
                      <option value="list">Lista</option>
                      <option value="grid">Siatka</option>
                    </select>
                  </div>

                  {/* Week Starts On */}
                  <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Calendar className="w-5 h-5 text-[#3B6EF6]" />
                      <span className="text-[15px] font-medium text-[#111827]">Początek tygodnia</span>
                    </div>
                    <select
                      value={prefs.week_starts_on}
                      onChange={(e) =>
                        patchPrefs({ week_starts_on: e.target.value as 'monday' | 'sunday' })
                      }
                      className="text-sm font-semibold text-[#3B6EF6] bg-transparent focus:outline-none cursor-pointer"
                    >
                      <option value="monday">Poniedziałek</option>
                      <option value="sunday">Niedziela</option>
                    </select>
                  </div>

                  {/* 24-Hour Time */}
                  <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Clock className="w-5 h-5 text-[#3B6EF6]" />
                      <span className="text-[15px] font-medium text-[#111827]">Czas 24-godzinny</span>
                    </div>
                    <button
                      onClick={() => patchPrefs({ use_24h: !prefs.use_24h })}
                      className={`w-12 h-7 rounded-full p-0.5 transition-colors cursor-pointer ${
                        prefs.use_24h ? 'bg-[#3B6EF6]' : 'bg-[#D1D5DB]'
                      }`}
                    >
                      <div
                        className={`w-6 h-6 rounded-full bg-white shadow transition-transform ${
                          prefs.use_24h ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </section>

              {/* NOTIFICATIONS GROUP (Screenshot 2) */}
              <section className="space-y-2">
                <p className="text-xs font-semibold text-[#8E95A5] px-2">Powiadomienia</p>
                <div className="ios-card rounded-[26px] divide-y divide-slate-100 overflow-hidden">
                  <button
                    onClick={handleRequestNotifications}
                    disabled={pushBusy}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F8F9FC] cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <Bell className="w-5 h-5 text-[#3B6EF6]" />
                      <div className="text-left">
                        <span className="text-[15px] font-medium text-[#111827] block">
                          Uprawnienia powiadomień (Web Push)
                        </span>
                        <span className="text-[11px] text-[#6B7280]">
                          Aktywne urządzenia: {pushDevices}
                        </span>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-[#3B6EF6]">
                      {notifStatus === 'granted' && pushDevices > 0
                        ? 'Aktywne ✓'
                        : notifStatus === 'denied'
                          ? 'Zablokowane'
                          : 'Włącz'}
                    </span>
                  </button>

                  {pushDevices > 0 && (
                    <button
                      onClick={handleTestPush}
                      disabled={pushBusy}
                      className="w-full px-4 py-3 text-left text-xs font-semibold text-[#3B6EF6] hover:bg-[#F8F9FC] cursor-pointer"
                    >
                      🔔 Wyślij testowe powiadomienie na ten telefon
                    </button>
                  )}

                  {pushMsg && (
                    <div className="px-4 py-2.5 text-xs font-medium text-[#2554D6] bg-[#EBF2FF]">
                      {pushMsg}
                    </div>
                  )}

                  <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Sunrise className="w-5 h-5 text-[#3B6EF6]" />
                      <span className="text-[15px] font-medium text-[#111827]">Podsumowanie dnia</span>
                    </div>
                    <button
                      onClick={() => patchPrefs({ daily_summary_enabled: !prefs.daily_summary_enabled })}
                      className={`w-12 h-7 rounded-full p-0.5 transition-colors cursor-pointer ${
                        prefs.daily_summary_enabled ? 'bg-[#3B6EF6]' : 'bg-[#D1D5DB]'
                      }`}
                    >
                      <div
                        className={`w-6 h-6 rounded-full bg-white shadow transition-transform ${
                          prefs.daily_summary_enabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Clock className="w-5 h-5 text-[#3B6EF6]" />
                      <span className="text-[15px] font-medium text-[#111827]">Godzina podsumowania</span>
                    </div>
                    <input
                      type="time"
                      value={prefs.daily_summary_time}
                      onChange={(e) => patchPrefs({ daily_summary_time: e.target.value })}
                      className="px-3 py-1.5 rounded-full bg-[#F2F4F8] text-sm font-semibold text-[#111827]"
                    />
                  </div>
                </div>
              </section>

              {/* TWODO COUPLE & SUPPORT KISS SECTION */}
              <section className="space-y-2">
                <p className="text-xs font-semibold text-[#8E95A5] px-2">TwoDo • Dla Dwojga i PWr</p>
                <div className="ios-card rounded-[26px] p-4 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-full bg-[#FCE8EE] text-[#E5537A] flex items-center justify-center">
                        <Heart className="w-5 h-5 fill-[#E5537A]" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-[#111827]">Wsparcie dewelopera</p>
                        <p className="text-xs text-[#6B7280]">Zebrane buziaki: {me.user.kiss_count} 💋</p>
                      </div>
                    </div>
                  </div>

                  {supportPending ? (
                    <div className="rounded-2xl bg-[#FCE8EE] p-3 text-center text-xs font-semibold text-[#B92D53]">
                      ⏳ Oczekiwanie na potwierdzenie buziaka przez dewelopera...
                    </div>
                  ) : (
                    <button
                      onClick={handleSupportKiss}
                      disabled={supportBusy}
                      className="w-full py-3 rounded-full bg-[#3B6EF6] text-white text-sm font-semibold shadow-sm cursor-pointer"
                    >
                      {supportBusy ? 'Wysyłanie...' : '💋 Wesprzyj dewelopera kolejnym buziakiem'}
                    </button>
                  )}

                  <div className="h-px bg-slate-100" />

                  <div className="grid grid-cols-3 gap-2">
                    <input
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Imię"
                      className="col-span-2 px-3.5 py-2.5 rounded-2xl bg-[#F4F6FA] text-sm font-medium"
                    />
                    <input
                      value={avatarEmoji}
                      onChange={(e) => setAvatarEmoji(e.target.value)}
                      className="px-3 py-2.5 rounded-2xl bg-[#F4F6FA] text-center text-lg"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] font-semibold text-[#6B7280]">Początek związku</label>
                      <input
                        type="date"
                        value={relationshipDate}
                        onChange={(e) => setRelationshipDate(e.target.value)}
                        className="w-full mt-1 px-3 py-2 rounded-2xl bg-[#F4F6FA] text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-[#6B7280]">Start semestru PWr</label>
                      <input
                        type="date"
                        value={pwrStart}
                        onChange={(e) => setPwrStart(e.target.value)}
                        className="w-full mt-1 px-3 py-2 rounded-2xl bg-[#F4F6FA] text-xs font-semibold"
                      />
                    </div>
                  </div>
                  <button
                    onClick={handleSaveProfile}
                    disabled={savingProfile}
                    className="w-full py-2.5 rounded-full bg-[#DCE8FD] text-[#2554D6] text-xs font-bold cursor-pointer"
                  >
                    {savingProfile ? 'Zapisywanie...' : 'Zapisz profil i daty'}
                  </button>
                  {savedToast && <p className="text-center text-xs font-semibold text-emerald-600">{savedToast}</p>}

                  {me.user.role === 'developer' && (
                    <div className="pt-1 space-y-1">
                      <button
                        onClick={async () => {
                          await paywallApi.resetForTesting();
                          setResetMsg('Paywall 1 Buziaka zresetowany do testów!');
                          window.setTimeout(() => setResetMsg(null), 3000);
                        }}
                        className="w-full py-2.5 rounded-full bg-[#F4F6FA] text-[#374151] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Dev: Zresetuj Paywall 1 Buziaka
                      </button>
                      {resetMsg && <p className="text-center text-xs font-semibold text-[#3B6EF6]">{resetMsg}</p>}
                    </div>
                  )}

                  <button
                    onClick={onLogout}
                    className="w-full py-2.5 rounded-full bg-rose-50 text-rose-600 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Wyloguj się ({me.user.username})
                  </button>
                </div>
              </section>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
