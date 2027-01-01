/**
 * /christmasjackpot: The Christmas Jackpot.
 *
 * 1,000 tokens to enter, one entry per account, one winner takes the whole
 * pot at 25 Dec 00:00 CET. The server (riftn-backend src/jackpot) owns the
 * clock, the list, the draw and the payout; this page shows them, lets people
 * enter, plays the reveal and lets anyone redo the draw maths.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Search, TreePine } from 'lucide-react';
import { useJackpotTree } from '@/lib/useJackpotTree';
import { SEOHead } from '@/components/SEOHead';
import { IslandAction, KitButton, PageBody, PageIsland, PageSection } from '@/components/app/page-kit/PageKit';
import { useAppTheme } from '@/contexts/ThemeContext';
import { isCanvasTheme } from '@/lib/canvas-themes';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { DhbAmount } from '@/components/app/DhbAmount';
import Share from '@/components/ui/cut-icons/share';
import { useAuth } from '@/contexts/AuthContext';
import { formatCount } from '@/lib/format-count';
import { tokenLabel } from '@/lib/token-label';
import { personName, personUsername } from '@/lib/person-name';
import { profilePath } from '@/lib/profile-path';
import {
  formatChance, formatTokens, useEnterJackpot, useJackpotCopy, useJackpotPeople, useJackpotProof, useJackpotStatus, verifyJackpotProof,
  type JackpotPerson,
} from '@/lib/jackpot';
import { JackpotInvite } from '@/components/app/jackpot/JackpotInvite';
import { Confetti, Countdown, DrawReel, JackpotTree, PersonAvatar, Snowfall, useCountdown } from '@/components/app/jackpot/JackpotParts';
import { LoadFailed } from '@/components/app/LoadFailed';
import { FadeRow } from '@/components/ui/fade-row';

const PAGE_URL = 'https://riftn.com/christmasjackpot';
const OG_IMAGE = 'https://riftn.com/og/jackpot.jpg';
const GOLD = '#f3c969';
const CHIP_STYLE = { background: 'var(--kit-chip-bg)', boxShadow: 'inset 0 0 0 1px var(--kit-hairline)' };
// Canvas themes (Winter, Hazy...) frost the hero like their other panels so the
// live background shows through (Requests 2d4c3075); a warm tint keeps it festive.
const HERO_GLASS_STYLE = {
  background: 'radial-gradient(130% 90% at 50% 0%, rgba(58,14,20,0.42) 0%, rgba(18,9,11,0.34) 50%, rgba(8,9,10,0.26) 100%)',
  backdropFilter: 'blur(22px) saturate(1.2)',
  boxShadow: 'inset 0 0 0 1px rgba(243,201,105,0.22)',
};

const HERO_STYLE = {
  background: 'radial-gradient(130% 90% at 50% 0%, #2a0f14 0%, #12090b 45%, #08090a 100%)',
  boxShadow: 'inset 0 0 0 1px rgba(243,201,105,0.18)',
};

function errorCode(err: unknown): string | undefined {
  const e = err as { code?: string; data?: { code?: string }; response?: { data?: { code?: string } } } | null;
  return e?.code ?? e?.data?.code ?? e?.response?.data?.code;
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-[10px] px-3 py-2" style={{ background: 'rgba(255,255,255,0.06)', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.1)' }}>
      <span className="block truncate text-[16px] font-bold leading-tight text-white">{children}</span>
      <span className="mt-0.5 block truncate text-[12px] leading-tight text-white/70">{label}</span>
    </div>
  );
}

function ProofRow({ label, value, href }: { label: string; value?: string | number | null; href?: string }) {
  const { tx } = useJackpotCopy();
  const text = value == null || value === '' ? tx('pending') : String(value);
  return (
    <div className="py-2" data-proof-row>
      <span className="block text-[12px] leading-tight opacity-70">{label}</span>
      {href && value != null ? (
        <a href={href} target="_blank" rel="noreferrer noopener" className="mt-0.5 block break-all font-mono text-[12px] leading-snug underline underline-offset-2">{text}</a>
      ) : (
        <span className="mt-0.5 block break-all font-mono text-[12px] leading-snug">{text}</span>
      )}
    </div>
  );
}

function PersonRow({ person, me, sub }: { person: JackpotPerson; me?: string | null; sub?: string }) {
  const handle = personUsername(person);
  return (
    <Link
      to={profilePath(handle || person.address)}
      className="flex min-w-0 items-center gap-3 rounded-[10px] px-1 py-2"
      data-person-row
    >
      <PersonAvatar person={person} size={36} ring={me === person.address ? GOLD : undefined} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-semibold leading-tight">{personName(person)}</span>
        {handle ? <span className="block truncate text-[12px] leading-tight opacity-70">@{handle}</span> : null}
      </span>
      {sub ? <span className="shrink-0 text-[12px] opacity-60">{sub}</span> : null}
    </Link>
  );
}

export default function JackpotPage() {
  const { tx, lang } = useJackpotCopy();
  const { isAuthenticated, openLoginModal, walletAddress, user } = useAuth();
  const { theme } = useAppTheme();
  const navigate = useNavigate();
  const status = useJackpotStatus(isAuthenticated);
  const data = status.data;
  const me = (walletAddress || '').toLowerCase() || null;
  const [query, setQuery] = useState('');
  const people = useJackpotPeople('');
  const searched = useJackpotPeople(query.trim());
  const [shown, setShown] = useState(20);
  const [confirming, setConfirming] = useState(false);
  const confirmationRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!confirming) return;
    const panel = confirmationRef.current;
    panel?.focus({ preventScroll: true });
    panel?.scrollIntoView?.({ block: 'center', behavior: 'instant' });
  }, [confirming]);

  const treeSection = useRef<HTMLDivElement>(null);
  const [inviting, setInviting] = useState(false);
  const enter = useEnterJackpot();
  const clock = useCountdown(data?.drawAt, data?.offset ?? 0);
  const drawn = data?.status === 'drawn' || data?.status === 'paid';
  // Until the first answer the card keeps the room of an open draw, so nothing below it moves.
  const waiting = status.isLoading;
  const failed = status.isLoadingError;
  const proof = useJackpotProof(!!data, data?.status);
  const [verify, setVerify] = useState<'idle' | 'busy' | 'ok' | 'bad'>('idle');

  // Play the reveal live when the draw lands while the page is open; later visitors get a Replay button.
  const seenStatus = useRef<string | undefined>(undefined);
  const [spin, setSpin] = useState(false);
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    if (!data) return;
    const before = seenStatus.current;
    seenStatus.current = data.status;
    if (!drawn) return;
    if (before && (before === 'open' || before === 'locked')) { setRevealed(false); setSpin(true); }
    else if (!before) setRevealed(true);
  }, [data, drawn]);
  const onReelDone = useCallback(() => { setRevealed(true); }, []);

  const share = () => {
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (nav.share) {
      void nav.share({ url: PAGE_URL, title: tx('metaTitle'), text: tx('shareText') }).catch(() => undefined);
      return;
    }
    void navigator.clipboard?.writeText(PAGE_URL).then(() => toast.success(tx('copied')));
  };

  const treePeople = people.data?.people ?? [];
  const winner = drawn && revealed ? data?.result?.winner : undefined;
  const tree = useJackpotTree(treePeople, me, winner);
  const myPortrait = me && { address: me, username: user?.username, displayName: user?.displayName, avatar: user?.avatarImageUrl };
  const locate = (person: JackpotPerson) => {
    tree.select(person);
    treeSection.current?.scrollIntoView({ block: 'center', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  };

  const doEnter = () => {
    enter.mutate(undefined, {
      onSuccess: () => {
        setConfirming(false);
        toast.success(tx('entered'));
        if (myPortrait) tree.select(myPortrait);
      },
      onError: (err) => {
        const code = errorCode(err);
        if (code === 'INSUFFICIENT') toast.error(tx('notEnough', { amount: formatTokens(data?.entry ?? '1000', lang) }));
        else if (code === 'CLOSED') toast.error(tx('closed'));
        else if (code === 'KIDS') toast.error(tx('kids'));
        else if (code === 'NOT_ELIGIBLE') toast.error(tx('notEligible'));
        else toast.error((err as Error)?.message || tx('enterFailed'));
      },
    });
  };

  const entryText = formatTokens(data?.entry ?? '1000', lang);
  const balance = Number(data?.you?.balance ?? 0);
  const short = !!data?.you && balance < Number(data?.entry ?? 1000);
  const open = data?.status === 'open' && clock.left > 0;
  const list = query.trim() ? searched.data?.people ?? [] : treePeople;
  const drawDate = useMemo(() => {
    if (!data?.drawAt) return '';
    try {
      return new Date(data.drawAt).toLocaleString(lang, { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'Europe/Paris', timeZoneName: 'short' });
    } catch {
      return new Date(data.drawAt).toUTCString();
    }
  }, [data?.drawAt, lang]);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: 'The Riftn Christmas Jackpot',
    description: tx('metaDescription'),
    startDate: '2026-12-25T00:00:00+01:00',
    eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode',
    eventStatus: 'https://schema.org/EventScheduled',
    location: { '@type': 'VirtualLocation', url: PAGE_URL },
    image: OG_IMAGE,
    url: PAGE_URL,
    organizer: { '@type': 'Organization', name: 'Riftn', url: 'https://riftn.com' },
  };

  const cta = () => {
    if (!data) return null;
    if (data.you?.entered) {
      return (
        <>
          <div className="rounded-[10px] px-3 py-2.5" style={{ background: 'rgba(243,201,105,0.12)', boxShadow: `inset 0 0 0 1px ${GOLD}55` }} data-jackpot-in>
            <p className="text-[14px] font-semibold text-white">{tx('youreIn')}</p>
            <p className="mt-0.5 text-[13px] leading-snug text-white/75">{tx('youreInBody')}</p>
          </div>
          {/* Same full-width quiet button as "Invite friends" right under it (Requests 19c1f965). */}
          {myPortrait ? (
            <KitButton variant="quiet" className="mt-3 w-full" onClick={() => locate(myPortrait)} data-on-media data-jackpot-find-me>
              {tx('findMe')}
            </KitButton>
          ) : null}
        </>
      );
    }
    if (!open) return <p className="text-[14px] font-semibold text-white/80">{tx('closed')}</p>;
    if (!isAuthenticated) {
      return <KitButton className="w-full" onClick={() => openLoginModal({ intent: 'login', path: '/app/christmasjackpot' })}>{tx('signIn')}</KitButton>;
    }
    if (data.you?.reason === 'KIDS') return <p className="text-[13px] text-white/80">{tx('kids')}</p>;
    if (data.you?.reason) return <p className="text-[13px] text-white/80">{tx('notEligible')}</p>;
    if (confirming) return null;
    return (
      <KitButton className="w-full" onClick={() => setConfirming(true)} data-jackpot-enter>
        <span className="inline-flex items-center gap-1.5">{tx('enter')} · <DhbAmount amount={entryText} /></span>
      </KitButton>
    );
  };

  return (
    <div className="min-h-screen">
      <SEOHead title={tx('metaTitle')} description={tx('metaDescription')} url={PAGE_URL} image={OG_IMAGE} jsonLd={jsonLd} />
      <PageIsland
        className="max-w-2xl mx-auto"
        back
        backFallback="/app"
        icon="jackpot"
        title={tx('title')}
        actions={<IslandAction label={tx('share')} onClick={share}><Share className="h-4 w-4" /></IslandAction>}
      />
      <PageBody measure className="mx-auto">
        <section className="relative overflow-hidden rounded-[16px] px-4 pb-4 pt-5" style={isCanvasTheme(theme) ? HERO_GLASS_STYLE : HERO_STYLE} data-keep-dark data-jackpot-hero>
          <Snowfall heavy={data?.status === 'locked'} />
          <Confetti run={revealed && drawn && spin} />
          <div className="relative" data-media-scrim>
            <div className="flex items-center justify-between gap-3">
              <span className="text-[12px] font-semibold uppercase tracking-[0.14em]" style={{ color: GOLD }}>{tx('eyebrow')}</span>
              {data ? <span className="shrink-0 text-[12px] text-white/70">{tx('watching', { n: formatCount(Math.max(1, data.watching)) })}</span> : null}
            </div>
            <h1 className="mt-1.5 text-[26px] font-bold leading-tight text-white">{tx('heading')}</h1>
            <p className="mt-1 text-[14px] leading-snug text-white/75">{tx('intro')}</p>

            <div className="mt-4 text-center" data-jackpot-pot>
              <span className="block text-[12px] font-semibold uppercase tracking-wide text-white/70">{tx('potLabel')}</span>
              <span className="mt-1 inline-flex items-center gap-2 text-[40px] font-extrabold leading-none tabular-nums" style={{ color: GOLD, textShadow: '0 0 24px rgba(243,201,105,0.35)' }}>
                {waiting ? <span className="theme-skeleton h-10 w-40 rounded-lg" /> : failed ? '–' : <DhbAmount amount={formatTokens(data?.pot ?? '0', lang)} iconClassName="h-8 w-8" />}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2">
              <Stat label={tx('peopleLabel')}>{waiting || failed ? '–' : formatCount(data?.participants ?? 0)}</Stat>
              <Stat label={tx('entryLabel')}><DhbAmount amount={entryText} /></Stat>
              <Stat label={tx('chanceLabel')}>{data?.you?.chance ? formatChance(data.you.chance, lang) : '–'}</Stat>
            </div>

            {waiting ? (
              <div className="mt-4" aria-hidden="true">
                <div className="theme-skeleton h-[118px] rounded-[10px]" />
                <div className="theme-skeleton mt-4 h-[42px] rounded-[10px]" />
              </div>
            ) : null}

            {failed ? <LoadFailed onRetry={status.refetch} className="mt-4" /> : null}

            {data?.status === 'open' ? (
              <div className="mt-4">
                <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-white/70">{tx('drawIn')}</p>
                <Countdown parts={clock} labels={[tx('days'), tx('hours'), tx('minutes'), tx('seconds')]} />
                <p className="mt-2 text-[12px] text-white/60">{tx('drawTime', { date: drawDate })}</p>
              </div>
            ) : null}

            {data?.status === 'locked' || (drawn && !revealed) ? (
              <div className="mt-4" data-jackpot-drawing>
                <p className="text-[15px] font-semibold text-white">{tx('drawing')}</p>
                {!drawn ? <p className="mt-0.5 text-[13px] text-white/70">{tx('drawingBody')}</p> : null}
                <DrawReel people={treePeople} winner={drawn ? data?.result?.winner : null} spin={drawn && spin} onDone={onReelDone} />
              </div>
            ) : null}

            {drawn && revealed && data?.result ? (
              <div className="mt-4 rounded-[12px] px-3 py-4 text-center" style={{ background: 'rgba(243,201,105,0.1)', boxShadow: `inset 0 0 0 1px ${GOLD}66` }} data-jackpot-winner>
                <p className="text-[13px] font-semibold uppercase tracking-wide" style={{ color: GOLD }}>{tx('winnerTitle')}</p>
                <div className="mt-3 flex justify-center"><PersonAvatar person={data.result.winner} size={72} ring={GOLD} /></div>
                <p className="mt-2 text-[20px] font-bold text-white">{personName(data.result.winner)}</p>
                {personUsername(data.result.winner) ? <p className="text-[13px] text-white/70">@{personUsername(data.result.winner)}</p> : null}
                <p className="mt-2 inline-flex items-center gap-1.5 text-[16px] font-semibold text-white">
                  {data.you?.won ? tx('youWon', { amount: '' }) : tx('theyWon', { amount: '' })}
                  <DhbAmount amount={formatTokens(data.result.prize, lang)} />
                </p>
                <p className="mt-1 text-[14px] font-semibold" style={{ color: GOLD }}>{tx('merry')}</p>
                <p className="mt-2 text-[12px] text-white/60">{data.result.paid ? tx('paidNote') : tx('payingNote')}</p>
                <button type="button" className="mt-3 text-[13px] font-semibold underline underline-offset-2 text-white/85" onClick={() => { setRevealed(false); setSpin(false); requestAnimationFrame(() => setSpin(true)); }}>
                  {tx('replay')}
                </button>
              </div>
            ) : null}

            {data?.status === 'closed' ? <p className="mt-4 text-[14px] font-semibold text-white/80">{tx('noPlayers')}</p> : null}
            {data?.cancelled ? (
              <div className="mt-4">
                <p className="text-[15px] font-semibold text-white">{tx('cancelledTitle')}</p>
                <p className="mt-0.5 text-[13px] text-white/75">{data.cancelled.refunded ? tx('cancelledBody') : tx('cancelledPending')}</p>
              </div>
            ) : null}

            {data?.status === 'open' ? <div className="mt-4">{cta()}</div> : null}
            {data?.status === 'open' && open && isAuthenticated && !data.you?.reason ? (
              <KitButton variant="quiet" className="mt-2 w-full" onClick={() => setInviting((v) => !v)} data-on-media data-jackpot-invite-open>
                {tx('inviteButton')}
              </KitButton>
            ) : null}
          </div>
        </section>

        {confirming && open && !data?.you?.entered ? (
          <div ref={confirmationRef} tabIndex={-1}>
            <PageSection title={tx('confirmTitle')} className="mt-3" data-jackpot-confirm>
              <p className="text-[13px] leading-snug opacity-80">{tx('confirmBody')}</p>
              <div className="mt-3 flex items-center justify-between gap-3 text-[14px]">
                <span className="opacity-75">{tx('yourBalance')}</span>
                <DhbAmount amount={formatTokens(data?.you?.balance ?? '0', lang)} className="font-semibold" />
              </div>
              {short ? (
                <div className="mt-3 flex items-center justify-between gap-3">
                  <span className="text-[13px] font-semibold">{tx('notEnough', { amount: entryText })}</span>
                  <KitButton variant="quiet" onClick={() => navigate('/app/wallet')}>{tx('getTokens')}</KitButton>
                </div>
              ) : null}
              <div className="mt-3 grid grid-cols-2 gap-2">
                <KitButton variant="quiet" onClick={() => setConfirming(false)}>{tx('cancel')}</KitButton>
                <KitButton onClick={doEnter} disabled={enter.isPending || short}>
                  {enter.isPending ? tx('entering') : <span className="inline-flex items-center gap-1.5">{tx('pay')} · <DhbAmount amount={entryText} /></span>}
                </KitButton>
              </div>
            </PageSection>
          </div>
        ) : null}

        {inviting && open && isAuthenticated ? <JackpotInvite onClose={() => setInviting(false)} /> : null}

        {waiting ? (
          <PageSection title={tx('nftTitle')} className="mt-3" aria-hidden>
            <p className="text-[13px] leading-snug opacity-80">{tx('nftBody')}</p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              {[0, 1].map((i) => (
                <div key={i}>
                  <div className="theme-skeleton aspect-square w-full rounded-[10px]" />
                  <div className="theme-skeleton mt-1.5 h-[18px] w-2/3 rounded" />
                </div>
              ))}
            </div>
          </PageSection>
        ) : null}

        {data?.nfts ? (
          <PageSection title={tx('nftTitle')} className="mt-3" data-jackpot-nfts>
            <p className="text-[13px] leading-snug opacity-80">{tx('nftBody')}</p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              {([['nftWinner', data.nfts.winner], ['nftEntry', data.nfts.entry]] as const).map(([label, art]) => (
                <figure key={label} className="m-0 min-w-0">
                  <img src={art.image} alt={art.name} loading="lazy" className="aspect-square w-full rounded-[10px] object-cover" />
                  <figcaption className="mt-1.5 truncate text-[12px] font-semibold">{tx(label)}</figcaption>
                </figure>
              ))}
            </div>
          </PageSection>
        ) : null}

        <PageSection title={tx('treeTitle')} className="mt-3" data-jackpot-tree-section>
          <p className="mb-3 text-[13px] leading-snug opacity-75">{tx('treeHint')}</p>
          <div ref={treeSection}>
            <JackpotTree
              tree={tree}
              me={me}
              winner={winner?.address}
              labels={{ zoomIn: tx('zoomIn'), zoomOut: tx('zoomOut'), title: tx('treeTitle') }}
              emptyText={data ? tx('emptyTree') : ''}
            />
          </div>
        </PageSection>

        {data?.recent?.length ? (
          <PageSection title={tx('recentTitle')} className="mt-3">
            <FadeRow className="flex gap-3 overflow-x-auto pb-1" data-jackpot-recent>
              {data.recent.map((p) => (
                <button key={p.address} type="button" onClick={() => locate(p)} className="flex w-16 shrink-0 flex-col items-center gap-1.5">
                  <PersonAvatar person={p} size={44} ring={me === p.address ? GOLD : undefined} />
                  <span className="w-full truncate text-center text-[11px] font-semibold">{personName(p)}</span>
                </button>
              ))}
            </FadeRow>
          </PageSection>
        ) : null}

        <PageSection title={`${tx('playersTitle')} · ${formatCount(people.data?.total ?? data?.participants ?? 0)}`} className="mt-3">
          <label className="flex items-center gap-2 rounded-[10px] px-3" style={CHIP_STYLE}>
            <Search className="h-4 w-4 shrink-0 opacity-60" />
            <input
              value={query}
              onChange={(e) => { setQuery(e.target.value); setShown(20); }}
              placeholder={tx('search')}
              className="h-10 min-w-0 flex-1 bg-transparent text-[16px] outline-none sm:text-[14px]"
              data-jackpot-search
            />
          </label>
          <div className="mt-2 divide-y divide-[var(--kit-hairline)]">
            {list.slice(0, shown).map(p => (
              <div key={p.address} className="flex items-center gap-2">
                <div className="min-w-0 flex-1"><PersonRow person={p} me={me} sub={p.index != null ? `#${p.index + 1}` : undefined} /></div>
                <button type="button" className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10" aria-label={`${tx('treeTitle')} · ${personName(p)}`} onClick={() => locate(p)}>
                  <TreePine size={18} />
                </button>
              </div>
            ))}
          </div>
          {query.trim() && searched.data && list.length === 0 ? <p className="py-3 text-[13px] opacity-70">{tx('noMatch')}</p> : null}
          {list.length > shown ? (
            <div className="mt-2"><KitButton variant="quiet" className="w-full" onClick={() => setShown(n => n + 120)}>{tx('showMore')}</KitButton></div>
          ) : null}
        </PageSection>

        <PageSection title={tx('rulesTitle')} className="mt-3">
          <ul className="space-y-2" data-jackpot-rules>
            {[tx('rule1', { amount: `${entryText} ${tokenLabel()}` }), tx('rule2'), tx('rule3'), tx('rule4'), tx('rule5'), tx('rule6')].map((line, i) => (
              <li key={i} className="flex gap-2 text-[13px] leading-snug opacity-85">
                <span aria-hidden="true" className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: 'var(--tint-accent, currentColor)' }} />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </PageSection>

        <PageSection title={tx('fairTitle')} className="mt-3" data-jackpot-proof>
          <div className="flex items-start gap-3">
            <ThemedIcon icon="jackpot" alt="" className="h-10 w-10 shrink-0 object-contain" />
            <p className="text-[13px] leading-snug opacity-80">{tx('fairBody')}</p>
          </div>
          <div className="mt-2 divide-y divide-[var(--kit-hairline)]">
            <ProofRow label={tx('drawId')} value={proof.data?.drawId} />
            <ProofRow label={tx('commitment')} value={proof.data?.commitment ?? data?.commitment} />
            <ProofRow label={tx('listHash')} value={proof.data?.participantsHash} />
            <ProofRow label={tx('beacon')} value={proof.data?.drand.round} href={proof.data?.drand.url} />
            <ProofRow label={tx('seed')} value={proof.data?.seed} />
            <ProofRow label={tx('finalHash')} value={proof.data?.finalHash} />
            <ProofRow label={tx('winningIndex')} value={proof.data?.winnerIndex} />
            <ProofRow label={tx('payoutRef')} value={proof.data?.payoutRef} />
          </div>
          <p className="mt-2 font-mono text-[11px] leading-snug opacity-60">{tx('method')}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <KitButton
              variant="quiet"
              disabled={!proof.data?.seed || verify === 'busy'}
              onClick={async () => {
                if (!proof.data) return;
                setVerify('busy');
                setVerify((await verifyJackpotProof(proof.data).catch(() => false)) ? 'ok' : 'bad');
              }}
            >
              {verify === 'busy' ? tx('verifying') : tx('verify')}
            </KitButton>
            {proof.data?.participants ? (
              <a
                data-kit-button="quiet"
                href={`data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(proof.data, null, 2))}`}
                download="christmas-jackpot-proof.json"
              >
                {tx('downloadList')}
              </a>
            ) : null}
          </div>
          {verify === 'ok' ? <p className="mt-2 text-[13px] font-semibold">{tx('verifyOk')}</p> : null}
          {verify === 'bad' ? <p className="mt-2 text-[13px] font-semibold text-red-400">{tx('verifyBad')}</p> : null}
        </PageSection>
      </PageBody>
    </div>
  );
}
