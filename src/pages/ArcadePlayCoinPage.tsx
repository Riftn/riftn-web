/**
 * One PlayCoin
 * ============
 * `/arcade/playcoins/:symbol`: a coin someone made in the Arcade, played
 * exactly like SillyCoin. Tap the coin, buy the same upgrades, send coins to
 * friends, climb that coin's top holders.
 *
 * PlayCoins are game points with no value: not a token, never connected to a
 * wallet. The server keeps the count (riftn-backend
 * src/games/playcoin.service.ts) with SillyCoin's limits: 15 taps a second,
 * auto-miners paid for up to 8 hours away. Taps are batched every few seconds.
 *
 * Look: a dark cabinet lit in the coin's own colours (from its generated
 * picture), the same in every theme, like every Arcade game.
 */
import { tapVibrate } from '@/lib/tap-vibration';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowLeft, ArrowUpRight, Atom, Bot, Cpu, Disc3, Drill, Flame, Hourglass, Infinity as InfinityIcon, Loader2, Moon, Orbit, Pickaxe, Send, Server, Sun, Truck, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { SEOHead } from '@/components/SEOHead';
import { ArcadeShareMenu } from '@/components/app/arcade/ArcadeShareMenu';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useAuth } from '@/contexts/AuthContext';
import { formatCount } from '@/lib/format-count';
import {
  SILLY_UPGRADES, playCoinArtUrl, playCoinMine, playCoinSend, playCoinState, playCoinUpgrade,
  type GamePlayer, type PlayCoinState, type SillyMe, type SillyUpgradeKind,
} from '@/lib/api/dehub/games';
import { personName, personHandle } from '@/lib/person-name';
import { ProfileFaceLink } from '@/components/app/ProfileFaceLink';
import { buildAvatarUrl } from '@/lib/media-url';

const MAX_TAPS_PER_SECOND = 15;
const SYNC_MS = 3000;
const NOTE_MAX = 80;
const OG_IMAGE = 'https://riftn.com/og/arcade-playcoins.jpg';

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
const num = (n: number) => formatCount(Math.floor(n));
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

/** The cabinet's colours, taken from the coin's picture. */
function useCabinet(accent: { rim: string; face: string; ink: string } | undefined) {
  return useMemo(() => {
    const face = accent?.face ?? '#FFD45C';
    const ink = accent?.ink ?? '#7B4A06';
    const rim = accent?.rim ?? '#B7791F';
    return {
      face,
      ink,
      rim,
      text: '#f4f4f5',
      dim: 'rgba(244,244,245,0.72)',
      panel: 'linear-gradient(180deg, rgba(24,24,30,0.96) 0%, rgba(12,12,16,0.96) 100%)',
      edge: `0 0 0 1px ${rim}66, 0 0 22px ${rim}26`,
      button: { background: face, color: ink, boxShadow: `0 0 10px ${face}80, inset 0 1px 0 rgba(255,255,255,0.35)` },
    };
  }, [accent?.face, accent?.ink, accent?.rim]);
}
type Cabinet = ReturnType<typeof useCabinet>;

function Section({ title, icon, children, cab }: { title: string; icon?: ReactNode; children: ReactNode; cab: Cabinet }) {
  return (
    <section data-keep-dark className="rounded-2xl p-4" style={{ background: cab.panel, boxShadow: cab.edge }}>
      <h2 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wider" style={{ color: cab.face }}>{icon}{title}</h2>
      {children}
    </section>
  );
}

function PlayerAvatar({ player }: { player: GamePlayer }) {
  const name = nameOf(player);
  return (
    <Avatar className="h-7 w-7 shrink-0">
      {player.avatarImageUrl ? <AvatarImage src={buildAvatarUrl(player.address, player.avatarImageUrl)} alt="" /> : null}
      <AvatarFallback className="bg-zinc-800 text-[11px] text-zinc-200">{name.replace('@', '').slice(0, 1).toUpperCase()}</AvatarFallback>
    </Avatar>
  );
}

function useNow(active: boolean, ms = 200) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(timer);
  }, [active, ms]);
  return now;
}

interface Floater { id: number; x: number; y: number; n: number }

function CoinGame({ symbol, wallet, data, onSignIn }: { symbol: string; wallet: string | null; data: PlayCoinState; onSignIn: () => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const signedIn = !!wallet;
  const coin = data.coin;
  const cab = useCabinet(coin.accent);

  const [base, setBase] = useState<{ me: SillyMe; at: number } | null>(null);
  const pending = useRef(0);
  const inflight = useRef(0);
  const [pendingShown, setPendingShown] = useState(0);
  const tapTimes = useRef<number[]>([]);
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const [pop, setPop] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [demoCoins, setDemoCoins] = useState(0);
  const floaterId = useRef(0);
  const awayShown = useRef(false);

  useEffect(() => {
    if (!data.me) return;
    setBase({ me: data.me, at: Date.now() });
    if (!awayShown.current && data.me.awayEarned > 0) {
      awayShown.current = true;
      const hours = Math.max(1, Math.round(data.me.awaySeconds / 3600));
      toast.success(t('games.playcoins.awayToast', { defaultValue: 'Your miners dug {{coins}} {{symbol}} while you were away ({{hours}} h).', coins: num(data.me.awayEarned), symbol: coin.symbol, hours }));
    }
  }, [data.me, coin.symbol, t]);

  const me = base?.me ?? null;
  const now = useNow(!!me && me.perSecond > 0);
  const live = me ? me.balance + (me.perSecond * Math.max(0, now - base!.at)) / 1000 + pendingShown * me.perTap : demoCoins;
  const apply = useCallback((next: SillyMe) => setBase({ me: next, at: Date.now() }), []);

  const takeTaps = useCallback(() => {
    const taps = pending.current;
    pending.current = 0;
    inflight.current = taps;
    return taps;
  }, []);
  const doneTaps = useCallback((taps: number, ok: boolean) => {
    inflight.current = 0;
    if (!ok) pending.current += taps;
    setPendingShown(pending.current);
  }, []);

  const flush = useCallback(async () => {
    if (!signedIn || pending.current <= 0 || inflight.current > 0) return;
    const taps = takeTaps();
    try {
      const res = await playCoinMine(symbol, taps);
      apply(res.me);
      doneTaps(taps, true);
    } catch {
      doneTaps(taps, false);
    }
  }, [signedIn, symbol, apply, takeTaps, doneTaps]);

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
      setFloaters((list) => [...list.slice(-14), { id, x, y, n: me?.perTap ?? 1 }]);
      window.setTimeout(() => setFloaters((list) => list.filter((f) => f.id !== id)), 850);
    }
  };

  const buy = async (kind: SillyUpgradeKind) => {
    if (!signedIn) return onSignIn();
    if (inflight.current > 0) return;
    setBusy(kind);
    const taps = takeTaps();
    try {
      const res = await playCoinUpgrade(symbol, kind, taps);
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
      const res = await playCoinSend(symbol, { to: to.trim(), amount: n, note: note.trim() || undefined, taps });
      apply(res.me);
      doneTaps(taps, true);
      toast.success(t('games.playcoins.sent', { defaultValue: 'Sent {{coins}} {{symbol}} to {{name}}', coins: num(n), symbol: coin.symbol, name: nameOf(res.transfer.other) }));
      setAmount('');
      setNote('');
      void queryClient.invalidateQueries({ queryKey: ['playcoin', symbol] });
      void queryClient.invalidateQueries({ queryKey: ['playcoins'] });
    } catch (e) {
      doneTaps(taps, false);
      toast.error(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const upgrades = (me?.allUpgrades ?? (Object.keys(SILLY_UPGRADES) as SillyUpgradeKind[]).map((kind) => ({
    kind, level: 0, cost: SILLY_UPGRADES[kind].base, maxed: false, perTap: SILLY_UPGRADES[kind].perTap, perSecond: SILLY_UPGRADES[kind].perSecond,
  }))).filter((u) => u.kind in UPGRADE_ICONS);

  const inputClass = 'rounded-lg bg-black/50 px-3 py-2 text-base text-white outline-none ring-1 ring-white/15 placeholder:text-zinc-500 sm:text-sm';

  return (
    <div className="flex flex-col gap-3">
      <style>{`
        @keyframes pc-pop { 0% { transform: scale(1) } 35% { transform: scale(0.9) } 70% { transform: scale(1.06) } 100% { transform: scale(1) } }
        @keyframes pc-float { 0% { opacity: 0; transform: translate(-50%, -20%) scale(0.8) } 15% { opacity: 1 } 100% { opacity: 0; transform: translate(-50%, -160%) scale(1.15) } }
        @media (prefers-reduced-motion: reduce) { .pc-anim { animation: none !important } }
      `}</style>

      <section
        data-keep-dark
        className="relative overflow-hidden rounded-2xl px-4 pb-5 pt-5 text-center"
        style={{ background: `radial-gradient(120% 80% at 50% 70%, ${coin.accent.rim}55 0%, #0b0b10 70%)`, boxShadow: cab.edge }}
      >
        <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: cab.face }}>{t('games.playcoins.balanceLabel', { defaultValue: 'Your {{symbol}}', symbol: coin.symbol })}</p>
        <p className="mt-1 break-all text-4xl font-extrabold tabular-nums text-white sm:text-5xl" aria-live="polite">{num(live)}</p>
        <p className="mt-1 text-xs" style={{ color: cab.dim }}>
          {t('games.sillycoin.rates', { defaultValue: '{{tap}} per tap · {{second}} a second', tap: num(me?.perTap ?? 1), second: num(me?.perSecond ?? 0) })}
        </p>

        <div className="relative mx-auto mt-4 h-52 w-52 select-none sm:h-60 sm:w-60">
          <button
            type="button"
            onPointerDown={(e) => { if (e.pointerType !== 'mouse' || e.button === 0) tap(e); }}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(e); } }}
            aria-label={t('games.sillycoin.tapLabel', { defaultValue: 'Tap to mine' })}
            className="relative h-full w-full touch-manipulation rounded-full outline-none focus-visible:ring-4 focus-visible:ring-white/50"
            style={{ WebkitTapHighlightColor: 'transparent' }}
          >
            <span key={`coin-${pop}`} className="pc-anim block h-full w-full" style={{ animation: pop ? 'pc-pop 180ms ease-out' : 'none' }}>
              <img src={playCoinArtUrl(coin.art)} alt="" draggable={false} className="h-full w-full object-contain" style={{ filter: `drop-shadow(0 0 24px ${coin.accent.rim}99)` }} />
            </span>
            {floaters.map((f) => (
              <span
                key={f.id}
                className="pc-anim pointer-events-none absolute whitespace-nowrap text-lg font-extrabold text-white"
                style={{ left: f.x, top: f.y, textShadow: `0 0 8px ${coin.accent.rim}, 0 2px 4px rgba(0,0,0,0.7)`, animation: 'pc-float 800ms ease-out forwards' }}
              >
                +{num(f.n)}
              </span>
            ))}
          </button>
        </div>
        <p className="mt-3 text-xs" style={{ color: cab.dim }}>{t('games.sillycoin.tapHint', { defaultValue: 'Tap the coin to mine. Up to 15 taps a second count.' })}</p>

        {!signedIn ? (
          <div className="mx-auto mt-4 flex max-w-sm flex-col items-center gap-2 rounded-xl bg-black/60 p-3 ring-1 ring-white/10">
            <p className="text-xs text-zinc-300">{t('games.playcoins.signInPrompt', { defaultValue: 'Sign in to keep your {{symbol}}, buy upgrades and send coins to friends.', symbol: coin.symbol })}</p>
            <button type="button" onClick={onSignIn} className="rounded-lg px-4 py-2 text-sm font-bold" style={cab.button}>
              {t('games.signIn', { defaultValue: 'Sign in' })}
            </button>
          </div>
        ) : null}
      </section>

      <Section cab={cab} title={t('games.sillycoin.upgradesTitle', { defaultValue: 'Upgrades' })} icon={<Pickaxe className="h-4 w-4" />}>
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {upgrades.map((u) => {
            const Icon = UPGRADE_ICONS[u.kind];
            const affordable = !!me && u.cost !== null && live >= u.cost;
            const canBuy = !(u.maxed || busy === u.kind || (signedIn && !affordable));
            return (
              <div key={u.kind} className="flex items-center gap-3 rounded-xl bg-black/40 px-3 py-2.5 ring-1 ring-white/10">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/5 ring-1 ring-white/10" style={{ color: cab.face }}><Icon className="h-5 w-5" /></span>
                <div className="min-w-0 flex-1 text-left">
                  <p className="truncate text-sm font-semibold text-white">
                    {t(`games.sillycoin.upgrade.${u.kind}`, { defaultValue: UPGRADE_NAMES[u.kind] })}
                    <span className="ml-1.5 text-xs font-normal text-zinc-400">{t('games.sillycoin.level', { defaultValue: 'Lv {{level}}', level: u.level })}</span>
                  </p>
                  <p className="text-xs leading-snug text-zinc-400">
                    {u.perTap
                      ? t('games.sillycoin.effectTap', { defaultValue: '+{{n}} per tap', n: num(u.perTap) })
                      : t('games.sillycoin.effectSecond', { defaultValue: '+{{n}} a second', n: num(u.perSecond) })}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!canBuy}
                  onClick={() => void buy(u.kind)}
                  className="flex max-w-[48%] shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold tabular-nums disabled:opacity-40"
                  style={canBuy ? cab.button : { ...cab.button, boxShadow: 'none' }}
                >
                  {busy === u.kind ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  <span className="truncate">{u.maxed ? t('games.sillycoin.maxed', { defaultValue: 'Max' }) : num(u.cost ?? 0)}</span>
                </button>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-zinc-400">{t('games.sillycoin.idleNote', { defaultValue: 'Auto-miners keep digging while you are away, for up to 8 hours.' })}</p>
      </Section>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Section cab={cab} title={t('games.playcoins.sendTitle', { defaultValue: 'Send {{symbol}}', symbol: coin.symbol })} icon={<Send className="h-4 w-4" />}>
          <div className="flex flex-col gap-2">
            <input value={to} onChange={(e) => setTo(e.target.value)} placeholder={t('games.sillycoin.toPlaceholder', { defaultValue: '@username' })} autoCapitalize="none" autoCorrect="off" spellCheck={false} className={inputClass} />
            <input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))} inputMode="numeric" placeholder={t('games.sillycoin.amountPlaceholder', { defaultValue: 'How many' })} className={inputClass} />
            <input value={note} onChange={(e) => setNote(e.target.value.slice(0, NOTE_MAX))} placeholder={t('games.sillycoin.notePlaceholder', { defaultValue: 'Note (optional)' })} maxLength={NOTE_MAX} className={inputClass} />
            <button type="button" disabled={busy === 'send'} onClick={() => void send()} className="mt-1 flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-bold disabled:opacity-50" style={cab.button}>
              {busy === 'send' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {t('games.sillycoin.sendButton', { defaultValue: 'Send' })}
            </button>
          </div>
          <p className="mt-3 text-xs text-zinc-400">{t('games.playcoins.sendNote', { defaultValue: 'They get the coins straight away. PlayCoins stay in the game: no wallet, no token.' })}</p>
          {data.transfers.length ? (
            <ul className="mt-3 flex flex-col gap-1.5">
              {data.transfers.slice(0, 6).map((tr) => (
                <li key={tr.id} className="flex items-center gap-2 text-xs">
                  {tr.direction === 'in' ? <ArrowDownLeft className="h-3.5 w-3.5 shrink-0" style={{ color: cab.face }} /> : <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-zinc-400" />}
                  <span className="min-w-0 flex-1 truncate text-zinc-300">
                    {tr.direction === 'in'
                      ? t('games.sillycoin.fromLine', { defaultValue: 'From {{name}}', name: nameOf(tr.other) })
                      : t('games.sillycoin.toLine', { defaultValue: 'To {{name}}', name: nameOf(tr.other) })}
                    {tr.note ? <span className="text-zinc-500"> · {tr.note}</span> : null}
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums text-white">{tr.direction === 'in' ? '+' : '−'}{num(tr.amount)}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </Section>

        <Section cab={cab} title={t('games.playcoins.holdersTitle', { defaultValue: 'Top holders' })} icon={<Wallet className="h-4 w-4" />}>
          {data.leaderboard.length ? (
            <ol className="flex flex-col gap-1.5">
              {data.leaderboard.map((row) => (
                <li key={row.player.address} className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 ${row.player.address === wallet ? 'bg-white/10' : ''}`}>
                  <span className="w-5 shrink-0 text-center text-xs font-bold tabular-nums text-zinc-500">{row.rank}</span>
                  <ProfileFaceLink person={row.player} name={nameOf(row.player)}>
                    <PlayerAvatar player={row.player} />
                  </ProfileFaceLink>
                  {row.player.username ? (
                    <Link to={`/${row.player.username}`} className="min-w-0 flex-1 truncate text-sm text-white hover:underline">{nameOf(row.player)}</Link>
                  ) : (
                    <span className="min-w-0 flex-1 truncate text-sm text-white">{nameOf(row.player)}</span>
                  )}
                  <span className="shrink-0 text-xs font-semibold tabular-nums" style={{ color: cab.face }}>{num(row.balance)}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-xs text-zinc-400">{t('games.playcoins.holdersEmpty', { defaultValue: 'Nobody holds any yet.' })}</p>
          )}
        </Section>
      </div>
    </div>
  );
}

export default function ArcadePlayCoinPage() {
  const { t } = useTranslation();
  const params = useParams<{ symbol: string }>();
  const symbol = String(params.symbol || '').toUpperCase();
  const { walletAddress, connect } = useAuth();
  const wallet = walletAddress?.toLowerCase() ?? null;
  const { data, isLoading, error } = useQuery({
    queryKey: ['playcoin', symbol, wallet],
    queryFn: () => playCoinState(symbol, !!wallet),
    staleTime: 15_000,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const coin = data?.coin;
  const title = coin ? `${coin.name} (${coin.symbol})` : symbol;
  const pageUrl = `https://riftn.com/arcade/playcoins/${symbol}`;

  return (
    <div data-glass-page data-theme-page-surface className="relative z-[1] min-h-screen bg-black">
      <SEOHead
        title={t('games.playcoins.coinSeoTitle', { defaultValue: '{{title}}: a PlayCoin | Riftn Arcade', title })}
        description={t('games.playcoins.coinSeoDescription', { defaultValue: 'Tap to mine {{symbol}}, buy upgrades and send coins to friends. A PlayCoin made on Riftn. Just for fun: PlayCoins have no value.', symbol })}
        image={OG_IMAGE}
        url={pageUrl}
      />
      <div className="mx-auto max-w-3xl px-4 pb-24 pt-6">
        <div className="mb-4 flex items-center gap-3">
          <Link
            to="/app/playcoins"
            aria-label={t('games.back', { defaultValue: 'Back' })}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-zinc-300 ring-1 ring-white/10 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          {coin ? <img src={playCoinArtUrl(coin.art)} alt="" className="h-9 w-9 shrink-0 object-contain" /> : null}
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-bold text-white">{title}</h1>
            {coin ? (
              <p className="truncate text-xs text-zinc-400">
                {t('games.playcoins.madeBy', { defaultValue: 'Made by {{name}}', name: nameOf(coin.creator) })}
                {' · '}
                {t('games.playcoins.holders', { defaultValue: '{{formattedCount}} holders', count: coin.holders, formattedCount: num(coin.holders) })}
              </p>
            ) : null}
          </div>
          {coin ? <ArcadeShareMenu slug={`playcoins/${coin.symbol}`} title={title} /> : null}
        </div>

        {isLoading ? (
          <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-zinc-500" /></div>
        ) : !data || error ? (
          <div data-keep-dark className="rounded-2xl bg-zinc-900 px-4 py-12 text-center">
            <p className="text-sm font-semibold text-white">{t('games.playcoins.notFound', { defaultValue: 'No PlayCoin called {{symbol}}', symbol })}</p>
            <Link to="/app/playcoins" className="mt-3 inline-block text-sm text-zinc-300 underline">{t('games.playcoins.seeAll', { defaultValue: 'See every PlayCoin' })}</Link>
          </div>
        ) : (
          <CoinGame key={`${symbol}-${wallet ?? 'guest'}`} symbol={symbol} wallet={wallet} data={data} onSignIn={() => void connect()} />
        )}

        <p className="mt-4 px-4 text-center text-xs leading-relaxed text-zinc-400">
          {t('games.playcoins.disclaimer', { defaultValue: 'PlayCoins are just for fun and have no value. They are not a cryptocurrency, never touch your wallet, and cannot be bought, sold or cashed out.' })}
        </p>
      </div>
    </div>
  );
}
