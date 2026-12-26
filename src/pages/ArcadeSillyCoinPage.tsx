/**
 * SillyCoin
 * =========
 * `/arcade/sillycoin`: a tap-to-mine idle game. Tap the coin, buy a bigger pick
 * and auto-miners, send coins to friends, climb the top 10.
 *
 * SillyCoins are just for fun and have no value: not a token, never connected
 * to a wallet, nothing to buy or cash out. The server keeps the count so that
 * sending works (riftn-backend src/games/sillycoin.service.ts). Taps are
 * batched and synced every few seconds; the server accepts at most 15 a second
 * and pays auto-miners for at most 8 hours away, so this page counts the same
 * way to keep the number on screen honest.
 *
 * Signed out, the coin still taps (nothing is saved) and the page asks to sign
 * in to keep the coins and send them.
 *
 * Look: Synthwave (picked by the request poster): purple dusk, a striped sun
 * setting behind a chrome coin, a neon grid rolling in, neon pink buttons.
 * The game keeps that look in every theme, like a cabinet in an arcade.
 *
 * Numbers read short (1.2M) by default; the 1.2M / 1,200,000 switch under the
 * balance shows every number in full instead, remembered on this device.
 */
import { GameLoading } from '@/components/app/games/GameLoading';
import { tapVibrate } from '@/lib/tap-vibration';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowLeft, ArrowUpRight, Atom, Bot, Cpu, Disc3, Drill, Flame, Hourglass, Infinity as InfinityIcon, Loader2, Moon, Orbit, Pickaxe, Send, Server, Sun, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { SEOHead } from '@/components/SEOHead';
import { ArcadeShareMenu } from '@/components/app/arcade/ArcadeShareMenu';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Switch } from '@/components/ui/switch';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { useAuth } from '@/contexts/AuthContext';
import { formatCount } from '@/lib/format-count';
import {
  SILLY_UPGRADES, sillyMine, sillySend, sillySetTransferNotifications, sillyState, sillyUpgrade,
  type GamePlayer, type SillyMe, type SillyState, type SillyUpgradeKind,
} from '@/lib/api/dehub/games';
import { personName, personHandle, initialOf } from '@/lib/person-name';
import { ProfileFaceLink } from '@/components/app/ProfileFaceLink';
import { buildAvatarUrl } from '@/lib/media-url';
import { LoadFailed } from '@/components/app/LoadFailed';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';

const PAGE_URL = 'https://riftn.com/arcade/sillycoin';
const OG_IMAGE = 'https://riftn.com/og/arcade-sillycoin.jpg';
const MAX_TAPS_PER_SECOND = 15;
const SYNC_MS = 3000;
const NOTE_MAX = 80;

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
const short = (n: number) => formatCount(Math.floor(n));
/** 1,200,000: the full number, for players who switch it on. */
const fullFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const full = (n: number) => fullFormat.format(Math.floor(n)); // exact-number
const NUMBERS_KEY = 'riftn:sillycoin:numbers';

/** Short (1.2M) or full (1,200,000) numbers, remembered on this device. */
function useNumberStyle() {
  const [fullNumbers, setFullNumbers] = useState(() => {
    try { return window.localStorage.getItem(NUMBERS_KEY) === 'full'; } catch { return false; }
  });
  const choose = useCallback((next: boolean) => {
    setFullNumbers(next);
    try { window.localStorage.setItem(NUMBERS_KEY, next ? 'full' : 'short'); } catch { /* private mode */ }
  }, []);
  return [fullNumbers, choose] as const;
}

/** Synthwave palette: the game looks the same in every theme. */
const SW = {
  pink: '#ff2bd6',
  pinkInk: '#1d0029',
  cyan: '#2de2ff',
  sun: '#ffd23f',
  lilac: '#e9c6ff',
  dim: '#b79bd6',
  faint: '#8f74b3',
  panel: 'linear-gradient(180deg, rgba(43,15,82,0.96) 0%, rgba(20,4,46,0.96) 100%)',
  glowPink: '0 0 8px rgba(255,43,214,0.85), 0 0 22px rgba(255,43,214,0.45)',
  glowCyan: '0 0 6px rgba(45,226,255,0.8), 0 0 16px rgba(45,226,255,0.35)',
};
const neonButton = { background: SW.pink, color: SW.pinkInk, boxShadow: '0 0 10px rgba(255,43,214,0.65), inset 0 1px 0 rgba(255,255,255,0.35)' };
const nameOf = (p: GamePlayer | null | undefined) =>
  !p ? '' : personHandle(p, personName(p));

const UPGRADE_ICONS: Record<SillyUpgradeKind, typeof Pickaxe> = {
  pick: Pickaxe, miner: Bot, rig: Drill, gpu: Cpu, excavator: Truck, farm: Server, quantum: Atom,
  lava: Flame, moon: Moon, asteroid: Orbit, dyson: Sun, portal: Disc3, timeloop: Hourglass, multiverse: InfinityIcon,
};
const UPGRADE_NAMES: Record<SillyUpgradeKind, string> = {
  pick: 'Bigger pick', miner: 'Auto-miner', rig: 'Drill rig', gpu: 'GPU rack', excavator: 'Excavator', farm: 'Server farm',
  quantum: 'Quantum miner', lava: 'Lava drill', moon: 'Moon base', asteroid: 'Asteroid catcher', dyson: 'Dyson swarm',
  portal: 'Neon portal', timeloop: 'Time loop', multiverse: 'Multiverse mine',
};


/** The coin itself: chrome with a neon rim, drawn here so it is crisp at any size. */
function CoinArt() {
  return (
    <svg viewBox="0 0 200 200" className="h-full w-full drop-shadow-[0_0_26px_rgba(255,43,214,0.55)]" aria-hidden>
      <defs>
        <linearGradient id="sc-chrome" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="38%" stopColor="#C9D3F0" />
          <stop offset="49%" stopColor="#5B3F8C" />
          <stop offset="53%" stopColor="#F5D0FE" />
          <stop offset="78%" stopColor="#A5B4FC" />
          <stop offset="100%" stopColor="#E0E7FF" />
        </linearGradient>
        <linearGradient id="sc-rim" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#2DE2FF" />
          <stop offset="50%" stopColor="#8B5CF6" />
          <stop offset="100%" stopColor="#FF2BD6" />
        </linearGradient>
        <linearGradient id="sc-letter" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="48%" stopColor="#E9D5FF" />
          <stop offset="52%" stopColor="#7C3AED" />
          <stop offset="100%" stopColor="#F0ABFC" />
        </linearGradient>
      </defs>
      <circle cx="100" cy="100" r="96" fill="url(#sc-rim)" />
      <circle cx="100" cy="100" r="86" fill="url(#sc-chrome)" />
      <circle cx="100" cy="100" r="70" fill="none" stroke="#FF2BD6" strokeOpacity="0.8" strokeWidth="3" />
      <text x="104" y="104" textAnchor="middle" dominantBaseline="central" fontSize="96" fontWeight="900" fill="#2DE2FF" fillOpacity="0.75" fontFamily="Inter, system-ui, sans-serif">S</text>
      <text x="99" y="100" textAnchor="middle" dominantBaseline="central" fontSize="96" fontWeight="900" fill="url(#sc-letter)" stroke="#FF2BD6" strokeWidth="2.5" fontFamily="Inter, system-ui, sans-serif">S</text>
      <ellipse cx="70" cy="50" rx="28" ry="10" fill="#FFFFFF" fillOpacity="0.55" transform="rotate(-28 70 50)" />
    </svg>
  );
}

const GRID_COLS = Array.from({ length: 29 }, (_, i) => i - 14);
const GRID_ROWS = Array.from({ length: 10 }, (_, i) => 400 * Math.pow((i + 1) / 10, 1.8));

/** The sunset behind the coin: a striped sun sinking into a neon grid. */
function SynthStage() {
  return (
    <>
      <div
        className="pointer-events-none absolute left-1/2 top-0 h-72 w-72 -translate-x-1/2 rounded-full sm:h-80 sm:w-80"
        style={{
          background: 'linear-gradient(180deg, #ffd23f 0%, #ff8a3d 38%, #ff2bd6 72%, #9d00ff 100%)',
          boxShadow: '0 0 60px rgba(255,43,214,0.45)',
          WebkitMaskImage: 'linear-gradient(180deg, #000 0 54%, transparent 54% 57%, #000 57% 64%, transparent 64% 68%, #000 68% 74%, transparent 74% 80%, #000 80% 85%, transparent 85% 92%, #000 92%)',
          maskImage: 'linear-gradient(180deg, #000 0 54%, transparent 54% 57%, #000 57% 64%, transparent 64% 68%, #000 68% 74%, transparent 74% 80%, #000 80% 85%, transparent 85% 92%, #000 92%)',
        }}
        aria-hidden
      />
      <div className="pointer-events-none absolute inset-x-[-40%] top-[250px] bottom-[-400px] z-0 overflow-hidden sm:top-[282px]" style={{ background: 'linear-gradient(180deg, #2b0a4f 0%, #12002b 70%)' }} aria-hidden>
        <div className="absolute inset-x-0 top-0 h-[2px]" style={{ background: SW.pink, boxShadow: '0 0 12px 2px rgba(255,43,214,0.9)' }} />
        <svg className="absolute inset-x-0 top-0 h-[280px] w-full" viewBox="0 0 1000 400" preserveAspectRatio="none">
          {GRID_COLS.map((k) => (
            <line key={`c${k}`} x1={500 + k * 34} y1={0} x2={500 + k * 230} y2={400} stroke="#ff2bd6" strokeOpacity={0.7} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          ))}
          {GRID_ROWS.map((y, i) => (
            <line key={`r${i}`} x1={0} y1={y} x2={1000} y2={y} stroke="#ff2bd6" strokeOpacity={0.3 + 0.06 * i} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
      </div>
    </>
  );
}

interface Floater { id: number; x: number; y: number; n: number }

function useNow(active: boolean, ms = 200) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(timer);
  }, [active, ms]);
  return now;
}

function Section({ title, icon, children, className = '' }: { title: string; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section data-keep-dark className={`rounded-2xl p-4 ${className}`} style={{ background: SW.panel, boxShadow: '0 0 0 1px rgba(255,43,214,0.28), 0 0 24px rgba(157,0,255,0.18)' }}>
      <h2 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wider" style={{ color: SW.cyan, textShadow: SW.glowCyan }}>{icon}{title}</h2>
      {children}
    </section>
  );
}

function PlayerAvatar({ player }: { player: GamePlayer }) {
  const name = nameOf(player);
  return (
    <Avatar className="h-7 w-7 shrink-0">
      {player.avatarImageUrl ? <AvatarImage src={buildAvatarUrl(player.address, player.avatarImageUrl)} alt="" /> : null}
      <AvatarFallback className="text-[11px]" style={{ background: '#3b1466', color: SW.lilac }}>{initialOf(name)}</AvatarFallback>
    </Avatar>
  );
}

function SillyGame({ wallet, data, retry, onSignIn }: { wallet: string | null; data: SillyState | undefined; /** Set once the game could not load. */ retry?: () => unknown; onSignIn: () => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const signedIn = !!wallet;
  const transferNotifications = useMutation({
    mutationFn: sillySetTransferNotifications,
    onSuccess: async ({ enabled }) => {
      const queryKey = ['sillycoin', wallet];
      await queryClient.cancelQueries({ queryKey, exact: true });
      queryClient.setQueryData<SillyState>(queryKey, (current) =>
        current ? { ...current, transferNotificationsEnabled: enabled } : current,
      );
    },
    onError: (error) => toast.error(errorText(error)),
  });

  // Server truth plus when it arrived; the screen adds miners and pending taps.
  const [base, setBase] = useState<{ me: SillyMe; at: number } | null>(null);
  const pending = useRef(0);
  /** Taps sent to the server and not answered yet: still on screen meanwhile. */
  const inflight = useRef(0);
  const [pendingShown, setPendingShown] = useState(0);
  const tapTimes = useRef<number[]>([]);
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const [pop, setPop] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [demoCoins, setDemoCoins] = useState(0);
  const floaterId = useRef(0);
  const awayShown = useRef(false);
  const [fullNumbers, setFullNumbers] = useNumberStyle();
  const num = fullNumbers ? full : short;
  const numRef = useRef(num);
  numRef.current = num;

  useEffect(() => {
    if (!data?.me) return;
    setBase({ me: data.me, at: Date.now() });
    if (!awayShown.current && data.me.awayEarned > 0) {
      awayShown.current = true;
      const hours = Math.max(1, Math.round(data.me.awaySeconds / 3600));
      toast.success(t('games.sillycoin.awayToast', { defaultValue: 'Your miners dug {{coins}} SillyCoins while you were away ({{hours}} h).', coins: numRef.current(data.me.awayEarned), hours }));
    }
  }, [data?.me, t]);

  const me = base?.me ?? null;
  const now = useNow(!!me && me.perSecond > 0);
  const live = me
    ? me.balance + (me.perSecond * Math.max(0, now - base!.at)) / 1000 + pendingShown * me.perTap
    : demoCoins;

  const apply = useCallback((next: SillyMe) => {
    setBase({ me: next, at: Date.now() });
  }, []);

  /** Take the waiting taps for a request; they stay on screen until it answers. */
  const takeTaps = useCallback(() => {
    const taps = pending.current;
    pending.current = 0;
    inflight.current = taps;
    return taps;
  }, []);
  /** The request answered: on success the server counted them, else keep them. */
  const doneTaps = useCallback((taps: number, ok: boolean) => {
    inflight.current = 0;
    if (!ok) pending.current += taps;
    setPendingShown(pending.current);
  }, []);

  /** Hand the server every tap made since the last sync. */
  const flush = useCallback(async () => {
    if (!signedIn) return;
    if (pending.current <= 0 || inflight.current > 0) return;
    const taps = takeTaps();
    try {
      const res = await sillyMine(taps);
      apply(res.me);
      doneTaps(taps, true);
    } catch {
      // Keep the taps for the next try rather than dropping them.
      doneTaps(taps, false);
    }
  }, [signedIn, apply, takeTaps, doneTaps]);

  useEffect(() => {
    if (!signedIn) return;
    const timer = window.setInterval(() => void flush(), SYNC_MS);
    const onHide = () => { if (document.visibilityState === 'hidden') void flush(); };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onHide);
      void flush();
    };
  }, [signedIn, flush]);

  const tap = (event: ReactPointerEvent<HTMLButtonElement> | ReactKeyboardEvent<HTMLButtonElement>) => {
    const at = Date.now();
    tapTimes.current = tapTimes.current.filter((x) => at - x < 1000);
    const counted = tapTimes.current.length < MAX_TAPS_PER_SECOND;
    if (counted) tapTimes.current.push(at);
    const per = me?.perTap ?? 1;
    if (counted) {
      if (signedIn) {
        pending.current += 1;
        setPendingShown(pending.current + inflight.current);
      } else {
        setDemoCoins((c) => c + 1);
      }
    }
    setPop((p) => p + 1);
    try { tapVibrate(6); } catch { /* not every browser has it */ }
    const rect = event.currentTarget.getBoundingClientRect();
    const hasPoint = 'clientX' in event && event.clientX > 0;
    const x = hasPoint ? (event as ReactPointerEvent).clientX - rect.left : rect.width / 2;
    const y = hasPoint ? (event as ReactPointerEvent).clientY - rect.top : rect.height / 3;
    if (counted) {
      const id = ++floaterId.current;
      setFloaters((list) => [...list.slice(-14), { id, x, y, n: per }]);
      window.setTimeout(() => setFloaters((list) => list.filter((f) => f.id !== id)), 850);
    }
  };

  const buy = async (kind: SillyUpgradeKind) => {
    if (!signedIn) return onSignIn();
    if (inflight.current > 0) return;
    setBusy(kind);
    const taps = takeTaps();
    try {
      const res = await sillyUpgrade(kind, taps);
      apply(res.me);
      doneTaps(taps, true);
      toast.success(t(`games.sillycoin.bought.${kind}`, { defaultValue: `${UPGRADE_NAMES[kind]} bought` }));
    } catch (e) {
      doneTaps(taps, false);
      toast.error(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  // ------------------------------------------------------------- sending
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const send = async () => {
    if (!signedIn) return onSignIn();
    const n = Math.floor(Number(amount));
    if (!to.trim() || !Number.isFinite(n) || n < 1) {
      toast.error(t('games.sillycoin.sendMissing', { defaultValue: 'Pick who to send to and how many.' }));
      return;
    }
    if (inflight.current > 0) return;
    setBusy('send');
    const taps = takeTaps();
    try {
      const res = await sillySend({ to: to.trim(), amount: n, note: note.trim() || undefined, taps });
      apply(res.me);
      doneTaps(taps, true);
      toast.success(t('games.sillycoin.sent', { defaultValue: 'Sent {{coins}} SillyCoins to {{name}}', coins: num(n), name: nameOf(res.transfer.other) }));
      setAmount('');
      setNote('');
      void queryClient.invalidateQueries({ queryKey: ['sillycoin'] });
    } catch (e) {
      doneTaps(taps, false);
      toast.error(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const upgrades = (me?.allUpgrades ?? me?.upgrades ?? (Object.keys(SILLY_UPGRADES) as SillyUpgradeKind[]).map((kind) => ({
    kind, level: 0, cost: SILLY_UPGRADES[kind].base, maxed: false, perTap: SILLY_UPGRADES[kind].perTap, perSecond: SILLY_UPGRADES[kind].perSecond,
  }))).filter((u) => u.kind in UPGRADE_ICONS);
  const transfers = data?.transfers ?? [];
  const board = data?.leaderboard ?? [];

  const inputClass = 'rounded-lg px-3 py-2 text-sm text-white outline-none ring-1 ring-[#ff2bd6]/30 placeholder:text-[#8f74b3] focus:ring-2 focus:ring-[#2de2ff]/70';
  const inputStyle = { background: 'rgba(10,0,26,0.55)' };

  return (
    <div className="flex flex-col gap-3">
      <style>{`
        @keyframes sc-pop { 0% { transform: scale(1) } 35% { transform: scale(0.9) } 70% { transform: scale(1.06) } 100% { transform: scale(1) } }
        @keyframes sc-float { 0% { opacity: 0; transform: translate(-50%, -20%) scale(0.8) } 15% { opacity: 1 } 100% { opacity: 0; transform: translate(-50%, -160%) scale(1.15) } }
        @keyframes sc-ring { 0% { opacity: 0.7; transform: scale(0.85) } 100% { opacity: 0; transform: scale(1.35) } }
        @media (prefers-reduced-motion: reduce) { .sc-anim { animation: none !important } }
      `}</style>

      <section
        data-keep-dark
        className="relative overflow-hidden rounded-2xl px-4 pb-5 pt-5 text-center"
        style={{ background: 'linear-gradient(180deg, #0b0120 0%, #1f0a3d 45%, #3a0d5e 100%)', boxShadow: '0 0 0 1px rgba(255,43,214,0.35), 0 0 34px rgba(255,43,214,0.2)' }}
      >
        <div className="pointer-events-none absolute inset-0 opacity-70" style={{ backgroundImage: 'radial-gradient(1px 1px at 12% 18%, #fff 50%, transparent 51%), radial-gradient(1px 1px at 78% 12%, #fff 50%, transparent 51%), radial-gradient(1.5px 1.5px at 88% 34%, #f0abfc 50%, transparent 51%), radial-gradient(1px 1px at 30% 8%, #a5f3fc 50%, transparent 51%), radial-gradient(1px 1px at 62% 26%, #fff 50%, transparent 51%), radial-gradient(1.5px 1.5px at 6% 40%, #fff 50%, transparent 51%)' }} aria-hidden />
        <p className="relative text-xs font-bold uppercase tracking-[0.2em]" style={{ color: SW.cyan, textShadow: SW.glowCyan }}>{t('games.sillycoin.balanceLabel', { defaultValue: 'Your SillyCoins' })}</p>
        <p className="relative mt-1 break-all text-4xl font-extrabold tabular-nums text-white sm:text-5xl" style={{ textShadow: SW.glowPink }} aria-live="polite">{num(live)}</p>
        <p className="relative mt-1 text-xs" style={{ color: SW.lilac }}>
          {t('games.sillycoin.rates', { defaultValue: '{{tap}} per tap · {{second}} a second', tap: num(me?.perTap ?? 1), second: num(me?.perSecond ?? 0) })}
        </p>

        <div role="radiogroup" aria-label={t('games.sillycoin.numberStyle', { defaultValue: 'Number style' })} className="relative mx-auto mt-3 inline-flex rounded-full p-0.5 ring-1 ring-[#ff2bd6]/50" style={{ background: 'rgba(10,0,26,0.6)' }}>
          {([false, true] as const).map((option) => {
            const on = fullNumbers === option;
            return (
              <button
                key={String(option)}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={option ? t('games.sillycoin.numbersFull', { defaultValue: 'Full numbers' }) : t('games.sillycoin.numbersShort', { defaultValue: 'Short numbers' })}
                onClick={() => setFullNumbers(option)}
                className="rounded-lg px-3 py-1 text-xs font-bold tabular-nums transition-colors"
                style={on ? neonButton : { color: SW.lilac }}
              >
                {option ? '1,200,000' : '1.2M'}
              </button>
            );
          })}
        </div>

        <div className="relative mx-auto mt-3 h-[300px] w-full select-none sm:h-[336px]">
          <SynthStage />
          <div className="absolute left-1/2 top-[56px] z-10 h-44 w-44 -translate-x-1/2 sm:top-[60px] sm:h-52 sm:w-52">
            <span key={`ring-${pop}`} className="sc-anim pointer-events-none absolute inset-0 rounded-full ring-4 ring-[#2de2ff]/80" style={{ animation: pop ? 'sc-ring 450ms ease-out forwards' : 'none', opacity: 0 }} />
            <button
              type="button"
              onPointerDown={(e) => { if (e.pointerType !== 'mouse' || e.button === 0) tap(e); }}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(e); } }}
              aria-label={t('games.sillycoin.tapLabel', { defaultValue: 'Tap to mine' })}
              className="relative h-full w-full touch-manipulation rounded-full outline-none focus-visible:ring-4 focus-visible:ring-[#2de2ff]/70"
              style={{ WebkitTapHighlightColor: 'transparent' }}
            >
              <span key={`coin-${pop}`} className="sc-anim block h-full w-full" style={{ animation: pop ? 'sc-pop 180ms ease-out' : 'none' }}>
                <CoinArt />
              </span>
              <Pickaxe className="pointer-events-none absolute -right-2 -top-2 h-11 w-11 rotate-12" style={{ color: SW.cyan, filter: 'drop-shadow(0 0 6px rgba(45,226,255,0.9))' }} aria-hidden />
              {floaters.map((f) => (
                <span
                  key={f.id}
                  className="sc-anim pointer-events-none absolute whitespace-nowrap text-lg font-extrabold"
                  style={{ left: f.x, top: f.y, color: SW.sun, textShadow: '0 0 8px rgba(255,43,214,0.9), 0 2px 4px rgba(0,0,0,0.7)', animation: 'sc-float 800ms ease-out forwards' }}
                >
                  +{num(f.n)}
                </span>
              ))}
            </button>
          </div>
          <p className="absolute inset-x-0 bottom-1 z-10 flex justify-center px-2">
            <span className="rounded-lg px-3 py-1 text-xs font-medium ring-1 ring-[#ff2bd6]/30" style={{ color: SW.lilac, background: 'rgba(18,0,43,0.88)' }}>{t('games.sillycoin.tapHint', { defaultValue: 'Tap the coin to mine. Up to 15 taps a second count.' })}</span>
          </p>
        </div>

        {!signedIn ? (
          <div className="relative z-10 mx-auto mt-4 flex max-w-sm flex-col items-center gap-2 rounded-xl p-3 ring-1 ring-[#ff2bd6]/40" style={{ background: 'rgba(14,0,34,0.92)' }}>
            <p className="text-xs" style={{ color: SW.lilac }}>{t('games.sillycoin.signInPrompt', { defaultValue: 'Sign in to save your SillyCoins, buy upgrades and send coins to friends.' })}</p>
            <button type="button" onClick={onSignIn} className="rounded-lg px-4 py-2 text-sm font-bold" style={neonButton}>
              {t('games.signIn', { defaultValue: 'Sign in' })}
            </button>
          </div>
        ) : null}
      </section>

      <Section title={t('games.sillycoin.upgradesTitle', { defaultValue: 'Upgrades' })} icon={<Pickaxe className="h-4 w-4" />}>
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {upgrades.map((u) => {
            const Icon = UPGRADE_ICONS[u.kind];
            const affordable = !!me && u.cost !== null && live >= u.cost;
            const canBuy = !(u.maxed || busy === u.kind || (signedIn && !affordable));
            return (
              <div key={u.kind} className="flex items-center gap-3 rounded-xl px-3 py-2.5 ring-1 ring-[#ff2bd6]/15" style={{ background: 'rgba(10,0,26,0.45)' }}>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ring-1 ring-[#2de2ff]/40" style={{ background: 'rgba(45,226,255,0.1)', color: SW.cyan, filter: 'drop-shadow(0 0 4px rgba(45,226,255,0.45))' }}><Icon className="h-5 w-5" /></span>
                <div className="min-w-0 flex-1 text-left">
                  <p className="truncate text-sm font-semibold text-white">
                    {t(`games.sillycoin.upgrade.${u.kind}`, { defaultValue: UPGRADE_NAMES[u.kind] })}
                    <span className="ml-1.5 text-xs font-normal" style={{ color: SW.faint }}>{t('games.sillycoin.level', { defaultValue: 'Lv {{level}}', level: u.level })}</span>
                  </p>
                  <p className="text-xs leading-snug" style={{ color: SW.dim }}>
                    {u.perTap
                      ? t('games.sillycoin.effectTap', { defaultValue: '+{{n}} per tap', n: num(u.perTap) })
                      : t('games.sillycoin.effectSecond', { defaultValue: '+{{n}} a second', n: num(u.perSecond) })}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!canBuy}
                  onClick={() => void buy(u.kind)}
                  className="flex max-w-[48%] shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold tabular-nums transition-opacity disabled:opacity-40"
                  style={canBuy ? neonButton : { ...neonButton, boxShadow: 'none' }}
                >
                  {busy === u.kind ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  <span className="truncate">{u.maxed ? t('games.sillycoin.maxed', { defaultValue: 'Max' }) : num(u.cost ?? 0)}</span>
                </button>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-xs" style={{ color: SW.faint }}>{t('games.sillycoin.idleNote', { defaultValue: 'Auto-miners keep digging while you are away, for up to 8 hours.' })}</p>
      </Section>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Section title={t('games.sillycoin.sendTitle', { defaultValue: 'Send SillyCoins' })} icon={<Send className="h-4 w-4" />}>
          <div className="flex flex-col gap-2">
            <input
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder={t('games.sillycoin.toPlaceholder', { defaultValue: '@username' })}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className={inputClass}
              style={inputStyle}
            />
            <input
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))}
              inputMode="numeric"
              placeholder={t('games.sillycoin.amountPlaceholder', { defaultValue: 'How many' })}
              className={inputClass}
              style={inputStyle}
            />
            <input
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, NOTE_MAX))}
              placeholder={t('games.sillycoin.notePlaceholder', { defaultValue: 'Note (optional)' })}
              maxLength={NOTE_MAX}
              className={inputClass}
              style={inputStyle}
            />
            <button
              type="button"
              disabled={busy === 'send'}
              onClick={() => void send()}
              className="mt-1 flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-bold disabled:opacity-50"
              style={neonButton}
            >
              {busy === 'send' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {t('games.sillycoin.sendButton', { defaultValue: 'Send' })}
            </button>
          </div>
          <p className="mt-3 text-xs" style={{ color: SW.faint }}>{t('games.sillycoin.sendNote', { defaultValue: 'They get the coins straight away. SillyCoins stay in the game: no wallet, no token.' })}</p>
          {signedIn && typeof data?.transferNotificationsEnabled === 'boolean' ? (
            <div className="mt-3 flex items-center justify-between gap-3">
              <label htmlFor="sillycoin-transfer-notifications" className="text-sm" style={{ color: SW.lilac }}>
                {t('games.sillycoin.transferNotifications', { defaultValue: 'Transfer notifications' })}
              </label>
              <Switch
                id="sillycoin-transfer-notifications"
                checked={data.transferNotificationsEnabled}
                onCheckedChange={(enabled) => transferNotifications.mutate(enabled)}
                disabled={transferNotifications.isPending}
                aria-busy={transferNotifications.isPending}
                className="data-[state=checked]:bg-[#ff2bd6]"
              />
            </div>
          ) : null}
          {transfers.length ? (
            <ul className="mt-3 flex flex-col gap-1.5">
              {transfers.slice(0, 6).map((tr) => (
                <li key={tr.id} className="flex items-center gap-2 text-xs">
                  {tr.direction === 'in' ? <ArrowDownLeft className="h-3.5 w-3.5 shrink-0" style={{ color: SW.cyan }} /> : <ArrowUpRight className="h-3.5 w-3.5 shrink-0" style={{ color: SW.pink }} />}
                  <span className="min-w-0 flex-1 truncate" style={{ color: SW.lilac }}>
                    {tr.direction === 'in'
                      ? t('games.sillycoin.fromLine', { defaultValue: 'From {{name}}', name: nameOf(tr.other) })
                      : t('games.sillycoin.toLine', { defaultValue: 'To {{name}}', name: nameOf(tr.other) })}
                    {tr.note ? <span style={{ color: SW.faint }}> · {tr.note}</span> : null}
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums" style={{ color: tr.direction === 'in' ? SW.cyan : SW.lilac }}>
                    {tr.direction === 'in' ? '+' : '−'}{num(tr.amount)}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </Section>

        <Section title={t('games.sillycoin.boardTitle', { defaultValue: 'Top miners' })} icon={<ThemedIcon icon="trophy" alt="" className="h-5 w-5 object-contain" />}>
          {board.length ? (
            <ol className="flex flex-col gap-1.5">
              {board.map((row) => (
                <li key={row.player.address} className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 ${row.player.address === wallet ? 'ring-1 ring-[#ff2bd6]/60' : ''}`} style={row.player.address === wallet ? { background: 'rgba(255,43,214,0.12)' } : undefined}>
                  <span className="w-5 shrink-0 text-center text-xs font-bold tabular-nums" style={{ color: SW.faint }}>{row.rank}</span>
                  <ProfileFaceLink person={row.player} name={nameOf(row.player)}>
                    <PlayerAvatar player={row.player} />
                  </ProfileFaceLink>
                  {row.player.username ? (
                    <Link to={`/${row.player.username}`} className="min-w-0 flex-1 truncate text-sm text-white hover:underline">{nameOf(row.player)}</Link>
                  ) : (
                    <span className="min-w-0 flex-1 truncate text-sm text-white">{nameOf(row.player)}</span>
                  )}
                  <span className="shrink-0 text-xs font-semibold tabular-nums" style={{ color: SW.sun, textShadow: '0 0 6px rgba(255,210,63,0.45)' }}>{num(row.totalMined)}</span>
                </li>
              ))}
            </ol>
          ) : !data ? (
            retry ? <LoadFailed onRetry={retry} /> : <PageRowsLoading rows={5} round oneLine picture="h-7 w-7" />
          ) : (
            <p className="text-xs" style={{ color: SW.faint }}>{t('games.sillycoin.boardEmpty', { defaultValue: 'Nobody has mined yet.' })}</p>
          )}
        </Section>
      </div>
    </div>
  );
}

export default function ArcadeSillyCoinPage() {
  const { t } = useTranslation();
  const { walletAddress, connect } = useAuth();
  const wallet = walletAddress?.toLowerCase() ?? null;
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['sillycoin', wallet],
    queryFn: () => sillyState(!!wallet),
    staleTime: 15_000,
    refetchOnWindowFocus: false,
  });
  const title = t('games.sillycoin.title', { defaultValue: 'SillyCoin' });

  return (
    <div data-glass-page data-theme-page-surface className="relative z-[1] min-h-screen bg-black">
      <SEOHead
        title={t('games.sillycoin.seoTitle', { defaultValue: 'SillyCoin mining simulator | Riftn Arcade' })}
        description={t('games.sillycoin.seoDescription', { defaultValue: 'Tap to mine SillyCoins, buy a bigger pick and auto-miners, and send coins to friends. Just for fun: SillyCoins have no value. Free on Riftn.' })}
        image={OG_IMAGE}
        url={PAGE_URL}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'VideoGame',
          name: 'SillyCoin',
          url: PAGE_URL,
          image: OG_IMAGE,
          applicationCategory: 'Game',
          gamePlatform: 'Web browser',
          playMode: 'SinglePlayer',
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        }}
      />
      <div className="mx-auto max-w-3xl px-4 pb-24 pt-6">
        <div className="mb-4 flex items-center gap-3">
          <Link
            to="/arcade"
            aria-label={t('games.back', { defaultValue: 'Back' })}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-zinc-300 ring-1 ring-white/10 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <ThemedIcon icon="arcade" alt="" className="h-9 w-9 shrink-0 object-contain" />
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-bold text-white">{title}</h1>
          </div>
          <ArcadeShareMenu slug="sillycoin" title={title} />
        </div>

        {isLoading && wallet ? (
          <GameLoading board="h-[560px]" />
        ) : (
          <SillyGame key={wallet ?? 'guest'} wallet={wallet} data={data} retry={isError ? refetch : undefined} onSignIn={() => void connect()} />
        )}

        <p data-keep-dark className="mt-4 rounded-xl px-4 py-3 text-center text-xs leading-relaxed ring-1 ring-[#9d00ff]/40" style={{ background: SW.panel, color: SW.lilac }}>
          {t('games.sillycoin.disclaimer', { defaultValue: 'SillyCoins are just for fun and have no value. They are not a cryptocurrency, never touch your wallet, and cannot be bought, sold or cashed out.' })}
        </p>
      </div>
    </div>
  );
}
