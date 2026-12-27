/**
 * StreamWich
 * ==========
 * `/arcade/streamwich`: SillyCoin for streamers. Every second you stream on
 * Riftn earns a coin (times your boosts). The server counts it from the
 * stream's own start and end and pays every minute while at least one other
 * person is watching; a new streamer's first 10 hours live pay even with
 * nobody there (riftn-backend src/streamwich).
 *
 * Coins buy boosts, four skins for this page (Classic, Paper, Neon,
 * Synthwave) and snacks for your stream pet any time, and can be sent to
 * anyone. Transfer notifications start off. Coins have no value: no token,
 * no wallet, nothing to buy or cash out.
 *
 * The page wears the skin you picked in every Riftn theme, so its colours are
 * set inline from `streamwich-skins`.
 */
import { GameLoading } from '@/components/app/games/GameLoading';
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowLeft, ArrowUpRight, Camera, Clapperboard, Lightbulb, Loader2, Mic, Palette, Radio, Send, Users, Zap } from 'lucide-react';
import { toast } from 'sonner';
import { SEOHead } from '@/components/SEOHead';
import { ArcadeShareMenu } from '@/components/app/arcade/ArcadeShareMenu';
import { SandwichArt, SKIN_ORDER, SW_SKINS, skinOf, type SwSkin } from '@/components/app/arcade/streamwich-skins';
import { PetSprite } from '@/components/app/pet/PetSprite';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Switch } from '@/components/ui/switch';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { useAuth } from '@/contexts/AuthContext';
import { formatCount } from '@/lib/format-count';
import {
  streamWichFeedPet, streamWichSend, streamWichSetTransferNotifications, streamWichSkin, streamWichState, streamWichUpgrade,
  type GamePlayer, type StreamWichMe, type StreamWichSkin, type StreamWichState, type StreamWichUpgradeKind,
} from '@/lib/api/dehub/games';
import { getMyPet } from '@/lib/api/dehub/stream-pet';
import { personName, personHandle, initialOf } from '@/lib/person-name';
import { ProfileFaceLink } from '@/components/app/ProfileFaceLink';
import { buildAvatarUrl } from '@/lib/media-url';
import { LoadFailed } from '@/components/app/LoadFailed';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';

const PAGE_URL = 'https://riftn.com/arcade/streamwich';
const OG_IMAGE = 'https://riftn.com/og/arcade-streamwich.jpg';
const NOTE_MAX = 80;

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
const short = (n: number) => formatCount(Math.floor(n));
const nameOf = (p: GamePlayer | null | undefined) =>
  !p ? '' : personHandle(p, personName(p));

const UPGRADE_ICONS: Record<StreamWichUpgradeKind, typeof Mic> = { mic: Mic, light: Lightbulb, cam: Camera, crew: Users, studio: Clapperboard };
const UPGRADE_NAMES: Record<StreamWichUpgradeKind, string> = { mic: 'Better mic', light: 'Ring light', cam: '4K camera', crew: 'Snack crew', studio: 'Studio' };
const UPGRADE_ORDER: StreamWichUpgradeKind[] = ['mic', 'light', 'cam', 'crew', 'studio'];
const SKIN_COSTS: Record<StreamWichSkin, number> = { classic: 0, paper: 2_500, neon: 6_000, synthwave: 12_000 };
const UPGRADE_BASE: Record<StreamWichUpgradeKind, { cost: number; boost: number }> = {
  mic: { cost: 400, boost: 0.1 }, light: { cost: 3_000, boost: 0.25 }, cam: { cost: 20_000, boost: 0.5 }, crew: { cost: 120_000, boost: 1 }, studio: { cost: 800_000, boost: 2.5 },
};

/** "7h 12m" or "12m". */
function hoursMinutes(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${Math.max(1, m)}m`;
}

function useNow(active: boolean, ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(timer);
  }, [active, ms]);
  return now;
}

function Panel({ skin, title, icon, children }: { skin: SwSkin; title: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <section
      data-keep-dark={skin.dark ? '' : undefined}
      data-keep-white={skin.dark ? undefined : ''}
      className="rounded-2xl p-4"
      style={{ background: skin.panel, boxShadow: `0 0 0 ${skin.id === 'paper' ? 1.5 : 1}px ${skin.panelEdge}` }}
    >
      <h2 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wider" style={{ color: skin.accent, textShadow: skin.id === 'neon' ? skin.glow : undefined }}>
        {icon}
        {title}
      </h2>
      {children}
    </section>
  );
}

function PlayerAvatar({ player, skin }: { player: GamePlayer; skin: SwSkin }) {
  const name = nameOf(player);
  return (
    <Avatar className="h-7 w-7 shrink-0">
      {player.avatarImageUrl ? <AvatarImage src={buildAvatarUrl(player.address, player.avatarImageUrl)} alt="" /> : null}
      <AvatarFallback className="text-[11px]" style={{ background: skin.field, color: skin.ink }}>{initialOf(name)}</AvatarFallback>
    </Avatar>
  );
}

function StreamWichGame({ wallet, data, retry, onSignIn }: { wallet: string | null; data: StreamWichState | undefined; /** Set once the game could not load. */ retry?: () => unknown; onSignIn: () => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const signedIn = !!wallet;
  const [me, setMe] = useState<StreamWichMe | null>(data?.me ?? null);
  const [busy, setBusy] = useState<string | null>(null);
  const [preview, setPreview] = useState<StreamWichSkin | null>(null);
  useEffect(() => {
    if (data?.me) setMe(data.me);
  }, [data?.me]);

  const skin = skinOf(preview ?? me?.skin ?? 'classic');
  const live = me?.live ?? null;
  const now = useNow(!!live?.earning);
  const btn: CSSProperties = { background: skin.buttonBg, color: skin.buttonInk, boxShadow: skin.id === 'neon' || skin.id === 'synthwave' ? skin.glow : undefined };

  const { data: myPet, isLoading: petLoading, isError: petFailed, refetch: refetchPet } = useQuery({
    queryKey: ['stream-pet', 'mine', wallet],
    queryFn: getMyPet,
    enabled: signedIn,
    staleTime: 60_000,
  });

  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['streamwich'] });
  const run = async (key: string, task: () => Promise<{ me: StreamWichMe }>, done?: string) => {
    if (!signedIn) return onSignIn();
    setBusy(key);
    try {
      const res = await task();
      setMe(res.me);
      if (done) toast.success(done);
      refresh();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const transferNotifications = useMutation({
    mutationFn: streamWichSetTransferNotifications,
    onSuccess: ({ enabled }) => {
      queryClient.setQueryData<StreamWichState>(['streamwich', wallet], (cur) => (cur ? { ...cur, transferNotificationsEnabled: enabled } : cur));
    },
    onError: (e) => toast.error(errorText(e)),
  });

  // This minute so far: what the next payout will bring if it keeps earning.
  const minuteSoFar = useMemo(() => {
    if (!live?.earning || !me) return 0;
    const next = Date.parse(live.nextPayAt);
    const into = Math.max(0, Math.min(60, 60 - (next - now) / 1000));
    return Math.floor(into * me.perSecond);
  }, [live, me, now]);
  const nextIn = live ? Math.max(0, Math.ceil((Date.parse(live.nextPayAt) - now) / 1000)) : 0;

  // ------------------------------------------------------------- sending
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const send = async () => {
    const n = Math.floor(Number(amount));
    if (!to.trim() || !Number.isFinite(n) || n < 1) {
      toast.error(t('games.streamwich.sendMissing', { defaultValue: 'Pick who to send to and how many.' }));
      return;
    }
    await run('send', async () => {
      const res = await streamWichSend({ to: to.trim(), amount: n, note: note.trim() || undefined });
      setAmount('');
      setNote('');
      toast.success(t('games.streamwich.sent', { defaultValue: 'Sent {{coins}} coins to {{name}}', coins: short(n), name: nameOf(res.transfer.other) }));
      return res;
    });
  };

  const upgrades = me?.upgrades ?? UPGRADE_ORDER.map((kind) => ({ kind, level: 0, boost: UPGRADE_BASE[kind].boost, cost: UPGRADE_BASE[kind].cost, maxed: false }));
  const skins = me?.skins ?? SKIN_ORDER.map((id) => ({ id, cost: SKIN_COSTS[id], owned: id === 'classic' }));
  const transfers = data?.transfers ?? [];
  const board = data?.leaderboard ?? [];
  const inputStyle: CSSProperties = { background: skin.field, color: skin.ink, boxShadow: `0 0 0 1px ${skin.panelEdge}` };
  const inputClass = 'rounded-lg px-3 py-2 text-base text-inherit outline-none sm:text-sm';

  let status: ReactNode;
  if (!signedIn) {
    status = t('games.streamwich.statusSignedOut', { defaultValue: 'Sign in, then go live to start earning.' });
  } else if (!live) {
    status = t('games.streamwich.statusOffline', { defaultValue: 'Go live on Riftn to earn {{n}} coins a minute.', n: short(me?.perMinute ?? 60) });
  } else if (live.reason === 'paused') {
    status = t('games.streamwich.statusPaused', { defaultValue: 'Your stream is paused. Coins start again when it resumes.' });
  } else if (live.reason === 'no-viewers') {
    status = t('games.streamwich.statusWaiting', { defaultValue: 'Live, waiting for a viewer. Coins start when someone is watching.' });
  } else {
    status = t('games.streamwich.statusEarning', { defaultValue: 'Live: +{{n}} so far this minute, paid in {{s}}s', n: short(minuteSoFar), s: nextIn });
  }

  return (
    <div className="flex flex-col gap-3">
      <section
        data-keep-dark={skin.dark ? '' : undefined}
        data-keep-white={skin.dark ? undefined : ''}
        data-streamwich-skin={skin.id}
        className="relative overflow-hidden rounded-2xl px-4 pb-5 pt-5 text-center"
        style={{ background: skin.bg, boxShadow: `0 0 0 ${skin.id === 'paper' ? 1.5 : 1}px ${skin.panelEdge}` }}
      >
        <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: skin.accent, textShadow: skin.id === 'paper' ? undefined : skin.glow }}>
          {t('games.streamwich.balanceLabel', { defaultValue: 'Your StreamWich coins' })}
        </p>
        <p className="mt-1 break-all text-4xl font-extrabold tabular-nums sm:text-5xl" style={{ color: skin.ink, textShadow: skin.glow }} aria-live="polite">
          {short(me?.balance ?? 0)}
        </p>
        <p className="mt-1 text-xs" style={{ color: skin.dim }}>
          {t('games.streamwich.rate', { defaultValue: '{{n}} a minute while live · x{{m}} boost', n: short(me?.perMinute ?? 60), m: (me?.multiplier ?? 1).toFixed(2).replace(/\.?0+$/, '') })}
        </p>

        <div className="relative mx-auto mt-3 flex justify-center">
          <SandwichArt skin={skin} size={180} live={!!live?.earning} />
          {live?.earning && minuteSoFar > 0 ? (
            <span className="absolute right-[18%] top-0 rounded-full px-2 py-0.5 text-xs font-extrabold tabular-nums" style={{ background: skin.buttonBg, color: skin.buttonInk }}>
              +{short(minuteSoFar)}
            </span>
          ) : null}
        </div>

        <p
          data-streamwich-status={live ? live.reason : 'offline'}
          className="mx-auto mt-3 inline-flex max-w-full items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold"
          style={{ background: skin.field, color: skin.ink, boxShadow: `0 0 0 1px ${skin.panelEdge}` }}
        >
          <span className="h-2 w-2 flex-none rounded-full" style={{ background: live?.earning ? '#ff3b3b' : skin.faint }} />
          <span className="min-w-0">{status}</span>
        </p>
        {live ? (
          <p className="mt-2 text-xs" style={{ color: skin.dim }}>
            {t('games.streamwich.thisStream', { defaultValue: 'This stream: {{coins}} coins · {{viewers}} watching', coins: short(live.coins), viewers: short(live.viewers) })}
          </p>
        ) : signedIn ? (
          <Link to="/live-studio" className="mt-3 inline-flex items-center gap-2 rounded-[10px] px-4 py-2 text-sm font-bold" data-own-ink style={btn}>
            <Radio className="h-4 w-4" />
            {t('games.streamwich.goLive', { defaultValue: 'Go live' })}
          </Link>
        ) : (
          <button type="button" onClick={onSignIn} className="mt-3 rounded-[10px] px-4 py-2 text-sm font-bold" data-own-ink style={btn}>
            {t('games.signIn', { defaultValue: 'Sign in' })}
          </button>
        )}
        {signedIn && (me?.graceSecondsLeft ?? 0) > 0 ? (
          <p className="mt-2 text-xs" style={{ color: skin.dim }}>
            {t('games.streamwich.grace', { defaultValue: 'New streamer: {{time}} left to earn even with nobody watching.', time: hoursMinutes(me!.graceSecondsLeft) })}
          </p>
        ) : null}
      </section>

      <Panel skin={skin} title={t('games.streamwich.boostsTitle', { defaultValue: 'Boosts' })} icon={<Zap className="h-4 w-4" />}>
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {upgrades.map((u) => {
            const Icon = UPGRADE_ICONS[u.kind];
            const affordable = !!me && u.cost !== null && me.balance >= u.cost;
            const canBuy = !(u.maxed || busy === u.kind || (signedIn && !affordable));
            return (
              <div key={u.kind} className="flex items-center gap-3 rounded-xl px-3 py-2.5" style={{ background: skin.field, boxShadow: `0 0 0 1px ${skin.panelEdge}` }}>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ color: skin.accent, boxShadow: `0 0 0 1px ${skin.panelEdge}` }}>
                  <Icon className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1 text-left">
                  <p className="truncate text-sm font-semibold" style={{ color: skin.ink }}>
                    {t(`games.streamwich.upgrade.${u.kind}`, { defaultValue: UPGRADE_NAMES[u.kind] })}
                    <span className="ml-1.5 text-xs font-normal" style={{ color: skin.faint }}>{t('games.streamwich.level', { defaultValue: 'Lv {{level}}', level: u.level })}</span>
                  </p>
                  <p className="text-xs" style={{ color: skin.dim }}>{t('games.streamwich.boostEach', { defaultValue: '+{{n}}% coins a level', n: Math.round(u.boost * 100) })}</p>
                </div>
                <button
                  type="button"
                  disabled={!canBuy}
                  onClick={() => void run(u.kind, () => streamWichUpgrade(u.kind), t('games.streamwich.bought', { defaultValue: '{{name}} bought', name: t(`games.streamwich.upgrade.${u.kind}`, { defaultValue: UPGRADE_NAMES[u.kind] }) }))}
                  className="flex shrink-0 items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs font-bold tabular-nums disabled:opacity-45"
                  data-own-ink style={btn}
                >
                  {busy === u.kind ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  {u.maxed ? t('games.streamwich.maxed', { defaultValue: 'Max' }) : short(u.cost ?? 0)}
                </button>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-xs" style={{ color: skin.faint }}>
          {t('games.streamwich.onlyStreaming', { defaultValue: 'Coins only come from streaming. Boosts raise what each live second pays.' })}
        </p>
      </Panel>

      <Panel skin={skin} title={t('games.streamwich.skinsTitle', { defaultValue: 'Skins' })} icon={<Palette className="h-4 w-4" />}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {skins.map((s) => {
            const look = SW_SKINS[s.id];
            const wearing = (me?.skin ?? 'classic') === s.id;
            return (
              <button
                key={s.id}
                type="button"
                data-streamwich-skin-tile={s.id}
                data-own-ink
                aria-pressed={wearing}
                onMouseEnter={() => setPreview(s.id)}
                onMouseLeave={() => setPreview(null)}
                onFocus={() => setPreview(s.id)}
                onBlur={() => setPreview(null)}
                disabled={busy === `skin-${s.id}` || wearing || (signedIn && !s.owned && (me?.balance ?? 0) < s.cost)}
                onClick={() => void run(`skin-${s.id}`, () => streamWichSkin(s.id), s.owned ? undefined : t('games.streamwich.skinBought', { defaultValue: '{{name}} skin bought', name: look.name }))}
                className="flex flex-col items-center gap-1 rounded-xl p-2 text-center transition-transform active:scale-[0.97] disabled:cursor-default"
                style={{ background: look.bg, boxShadow: `0 0 0 ${wearing ? 2 : 1}px ${wearing ? skin.accent : look.panelEdge}`, opacity: !wearing && signedIn && !s.owned && (me?.balance ?? 0) < s.cost ? 0.6 : 1 }}
              >
                <SandwichArt skin={look} size={64} />
                <span className="text-xs font-bold" style={{ color: look.ink }}>{t(`games.streamwich.skin.${s.id}`, { defaultValue: look.name })}</span>
                <span className="text-[11px] font-semibold tabular-nums" style={{ color: look.dim }}>
                  {wearing
                    ? t('games.streamwich.wearing', { defaultValue: 'Wearing' })
                    : s.owned
                      ? t('games.streamwich.wear', { defaultValue: 'Wear' })
                      : t('games.streamwich.cost', { defaultValue: '{{n}} coins', n: short(s.cost) })}
                </span>
              </button>
            );
          })}
        </div>
      </Panel>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Panel skin={skin} title={t('games.streamwich.petTitle', { defaultValue: 'Feed your pet' })}>
          {myPet?.pet ? (
            <div className="flex items-center gap-3">
              <PetSprite look={myPet.pet.look} color={myPet.pet.color} stage={myPet.pet.stage} mood={myPet.pet.mood} size={72} alive title={myPet.pet.name} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold" style={{ color: skin.ink }}>{myPet.pet.name}</p>
                <p className="text-xs" style={{ color: skin.dim }}>
                  {t('games.streamwich.petToday', { defaultValue: '{{done}} of {{cap}} snacks today', done: short(me?.pet.today ?? 0), cap: short(me?.pet.perDay ?? 10) })}
                </p>
              </div>
              <button
                type="button"
                disabled={busy === 'pet' || (me ? me.balance < me.pet.cost || me.pet.today >= me.pet.perDay : false)}
                onClick={() => void run('pet', async () => {
                  const res = await streamWichFeedPet();
                  void queryClient.invalidateQueries({ queryKey: ['stream-pet'] });
                  return res;
                }, t('games.streamwich.petFed', { defaultValue: '{{pet}} ate a snack', pet: myPet.pet!.name }))}
                className="flex shrink-0 items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs font-bold tabular-nums disabled:opacity-45"
                data-own-ink style={btn}
              >
                {busy === 'pet' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                {t('games.streamwich.petButton', { defaultValue: 'Snack · {{n}}', n: short(me?.pet.cost ?? 300) })}
              </button>
            </div>
          ) : petLoading ? (
            <PageRowsLoading rows={1} picture="h-[72px] w-[72px]" />
          ) : petFailed ? (
            <LoadFailed onRetry={refetchPet} />
          ) : (
            <p className="text-sm" style={{ color: skin.dim }}>
              {t('games.streamwich.petNone', { defaultValue: 'Hatch a stream pet in Live Studio, then buy it snacks here any time.' })}{' '}
              <Link to="/live-studio" className="font-semibold underline" style={{ color: skin.accent }}>{t('games.streamwich.petHatch', { defaultValue: 'Open Live Studio' })}</Link>
            </p>
          )}
        </Panel>

        <Panel skin={skin} title={t('games.streamwich.sendTitle', { defaultValue: 'Send coins' })} icon={<Send className="h-4 w-4" />}>
          <div className="flex flex-col gap-2">
            <input value={to} onChange={(e) => setTo(e.target.value)} placeholder={t('games.streamwich.toPlaceholder', { defaultValue: '@username' })} autoCapitalize="none" autoCorrect="off" spellCheck={false} className={inputClass} style={inputStyle} />
            <input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))} inputMode="numeric" placeholder={t('games.streamwich.amountPlaceholder', { defaultValue: 'How many' })} className={inputClass} style={inputStyle} />
            <input value={note} onChange={(e) => setNote(e.target.value.slice(0, NOTE_MAX))} placeholder={t('games.streamwich.notePlaceholder', { defaultValue: 'Note (optional)' })} maxLength={NOTE_MAX} className={inputClass} style={inputStyle} />
            <button type="button" disabled={busy === 'send'} onClick={() => void send()} className="mt-1 flex items-center justify-center gap-2 rounded-[10px] px-4 py-2 text-sm font-bold disabled:opacity-45" data-own-ink style={btn}>
              {busy === 'send' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {t('games.streamwich.sendButton', { defaultValue: 'Send' })}
            </button>
          </div>
          {signedIn && typeof data?.transferNotificationsEnabled === 'boolean' ? (
            <div className="mt-3 flex items-center justify-between gap-3">
              <label htmlFor="streamwich-transfer-notifications" className="text-sm" style={{ color: skin.dim }}>
                {t('games.streamwich.transferNotifications', { defaultValue: 'Transfer notifications' })}
              </label>
              <Switch
                id="streamwich-transfer-notifications"
                checked={data.transferNotificationsEnabled}
                onCheckedChange={(enabled) => transferNotifications.mutate(enabled)}
                disabled={transferNotifications.isPending}
              />
            </div>
          ) : null}
          {transfers.length ? (
            <ul className="mt-3 flex flex-col gap-1.5">
              {transfers.slice(0, 6).map((tr) => (
                <li key={tr.id} className="flex items-center gap-2 text-xs">
                  {tr.direction === 'in' ? <ArrowDownLeft className="h-3.5 w-3.5 shrink-0" style={{ color: skin.accent2 }} /> : <ArrowUpRight className="h-3.5 w-3.5 shrink-0" style={{ color: skin.accent }} />}
                  <span className="min-w-0 flex-1 truncate" style={{ color: skin.dim }}>
                    {tr.direction === 'in'
                      ? t('games.streamwich.fromLine', { defaultValue: 'From {{name}}', name: nameOf(tr.other) })
                      : t('games.streamwich.toLine', { defaultValue: 'To {{name}}', name: nameOf(tr.other) })}
                    {tr.note ? <span style={{ color: skin.faint }}> · {tr.note}</span> : null}
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums" style={{ color: skin.ink }}>{tr.direction === 'in' ? '+' : '−'}{short(tr.amount)}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </Panel>
      </div>

      <Panel skin={skin} title={t('games.streamwich.boardTitle', { defaultValue: 'Top streamers' })} icon={<ThemedIcon icon="trophy" alt="" className="h-5 w-5 object-contain" />}>
        {board.length ? (
          <ol className="flex flex-col gap-1.5">
            {board.map((row) => (
              <li key={row.player.address} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5" style={row.player.address === wallet ? { background: skin.field, boxShadow: `0 0 0 1px ${skin.accent}` } : undefined}>
                <span className="w-5 shrink-0 text-center text-xs font-bold tabular-nums" style={{ color: skin.faint }}>{row.rank}</span>
                <ProfileFaceLink person={row.player} name={nameOf(row.player)}>
                  <PlayerAvatar player={row.player} skin={skin} />
                </ProfileFaceLink>
                {row.player.username ? (
                  <Link to={`/${row.player.username}`} className="min-w-0 flex-1 truncate text-sm hover:underline" style={{ color: skin.ink }}>{nameOf(row.player)}</Link>
                ) : (
                  <span className="min-w-0 flex-1 truncate text-sm" style={{ color: skin.ink }}>{nameOf(row.player)}</span>
                )}
                <span className="shrink-0 text-xs font-semibold tabular-nums" style={{ color: skin.accent }}>{short(row.totalEarned)}</span>
              </li>
            ))}
          </ol>
        ) : !data ? (
          retry ? <LoadFailed onRetry={retry} /> : <PageRowsLoading rows={5} round oneLine picture="h-7 w-7" />
        ) : (
          <p className="text-xs" style={{ color: skin.faint }}>{t('games.streamwich.boardEmpty', { defaultValue: 'Nobody has earned yet.' })}</p>
        )}
      </Panel>

      <p
        data-keep-dark={skin.dark ? '' : undefined}
        data-keep-white={skin.dark ? undefined : ''}
        className="rounded-xl px-4 py-3 text-center text-xs leading-relaxed"
        style={{ background: skin.panel, color: skin.dim, boxShadow: `0 0 0 1px ${skin.panelEdge}` }}
      >
        {t('games.streamwich.disclaimer', { defaultValue: 'StreamWich coins are just for fun and have no value. They are not a cryptocurrency, never touch your wallet, and cannot be bought, sold or cashed out. They only come from streaming on Riftn: a coin a second while someone is watching (new streamers get their first 10 hours live even with nobody there).' })}
      </p>
    </div>
  );
}

export default function ArcadeStreamWichPage() {
  const { t } = useTranslation();
  const { walletAddress, connect } = useAuth();
  const wallet = walletAddress?.toLowerCase() ?? null;
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['streamwich', wallet],
    queryFn: () => streamWichState(!!wallet),
    staleTime: 10_000,
    // While live, payouts land every minute: keep the balance current.
    refetchInterval: (query) => (query.state.data?.me?.live ? 15_000 : 60_000),
    refetchOnWindowFocus: true,
  });
  const title = t('games.streamwich.title', { defaultValue: 'StreamWich' });

  return (
    <div data-glass-page data-theme-page-surface className="relative z-[1] min-h-screen bg-black">
      <SEOHead
        title={t('games.streamwich.seoTitle', { defaultValue: 'StreamWich: coins for streaming | Riftn Arcade' })}
        description={t('games.streamwich.seoDescription', { defaultValue: 'Earn a coin every second you stream on Riftn. Buy boosts, skins and snacks for your stream pet, and send coins to friends. Just for fun: coins have no value. Free on Riftn.' })}
        image={OG_IMAGE}
        url={PAGE_URL}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'VideoGame',
          name: 'StreamWich',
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
          <Link to="/arcade" aria-label={t('games.back', { defaultValue: 'Back' })} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-zinc-300 ring-1 ring-white/10 hover:text-white">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <ThemedIcon icon="arcade" alt="" className="h-9 w-9 shrink-0 object-contain" />
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-bold text-white">{title}</h1>
          </div>
          <ArcadeShareMenu slug="streamwich" title={title} />
        </div>

        {isLoading && wallet ? (
          <GameLoading />
        ) : (
          <StreamWichGame key={wallet ?? 'guest'} wallet={wallet} data={data} retry={isError ? refetch : undefined} onSignIn={() => void connect()} />
        )}
      </div>
    </div>
  );
}
