/**
 * PlayCoins
 * =========
 * `/app/playcoins` (Discover > PlayCoins, and the Arcade's PlayCoins card): a
 * wallet for play coins, kept apart from the real wallet.
 *
 *  - Your play coins: SillyCoin, StreamWich and every PlayCoin you hold, with
 *    what the auto-miners add each second.
 *  - Make your PlayCoin: a name, a symbol and a generated coin picture (shuffle
 *    until you like it, or "Draw it for me": four pictures drawn from the name
 *    and an optional style line, tap one). One per person. It then plays like SillyCoin at
 *    /arcade/playcoins/<SYMBOL>.
 *  - Most held: every PlayCoin, the ones the most people hold first.
 *
 * Game points only, never real tokens (riftn-backend src/games/playcoin.service.ts).
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronRight, Loader2, Shuffle, WandSparkles } from 'lucide-react';
import { toast } from 'sonner';
import { SEOHead } from '@/components/SEOHead';
import { KitButton, PageBody, PageEmpty, PageIsland, PageRowsLoading, PageSection } from '@/components/app/page-kit/PageKit';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { formatCount } from '@/lib/format-count';
import {
  playCoinArtUrl, playCoinCreate, playCoinDraw, playCoinSetLook, playCoinsOverview, randomPlayCoinSeed, sameCoinName,
  type GamePlayer, type PlayCoin, type PlayCoinsOverview,
} from '@/lib/api/dehub/games';
import { personName, personHandle } from '@/lib/person-name';
import { LoadFailed } from '@/components/app/LoadFailed';

// Shared as the Arcade address: the SEO worker draws its card there.
const PAGE_URL = 'https://riftn.com/arcade/playcoins';
const OG_IMAGE = 'https://riftn.com/og/arcade-playcoins.jpg';

const num = (n: number) => formatCount(Math.floor(n));
const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
const nameOf = (p: GamePlayer | null | undefined) =>
  !p ? '' : personHandle(p, personName(p));

/** SillyCoin and StreamWich: round cuts of their Arcade art. */
const GAME_ART: Record<string, { art: string; href: string }> = {
  sillycoin: { art: '/playcoins/sillycoin.webp', href: '/arcade/sillycoin' },
  streamwich: { art: '/playcoins/streamwich.webp', href: '/arcade/streamwich' },
};

function CoinRow({ href, art, round, title, sub, value, valueSub }: { href: string; art: string; round?: boolean; title: ReactNode; sub?: ReactNode; value?: ReactNode; valueSub?: ReactNode }) {
  return (
    <li>
      <Link to={href} className="flex items-center gap-3 rounded-lg px-1 py-2 [@media(hover:hover)]:hover:bg-white/5">
        <img src={art} alt="" loading="lazy" className={`h-10 w-10 shrink-0 ${round ? 'rounded-full object-cover' : 'object-contain'}`} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-semibold text-white">{title}</p>
          {sub ? <p className="truncate text-[12px] text-zinc-400">{sub}</p> : null}
        </div>
        {value !== undefined ? (
          <div className="shrink-0 text-right">
            <p className="text-[14px] font-semibold tabular-nums text-white">{value}</p>
            {valueSub ? <p className="text-[12px] tabular-nums text-zinc-400">{valueSub}</p> : null}
          </div>
        ) : null}
        <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden />
      </Link>
    </li>
  );
}

/**
 * "Draw it for me": a style line and a Draw button, then four pictures drawn
 * from the coin's name. Tapping one hands it to `onPick`.
 */
function DrawPictures({ name, picked, onPick, disabled }: { name: string; picked: string | null; onPick: (url: string) => void; disabled?: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [style, setStyle] = useState('');
  const [drawing, setDrawing] = useState(false);
  const [pictures, setPictures] = useState<string[]>([]);
  const ready = name.trim().length >= 2;

  const draw = async () => {
    if (drawing || !ready) return;
    setDrawing(true);
    try {
      const res = await playCoinDraw(name.trim(), style.trim());
      setPictures(res.pictures);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setDrawing(false);
    }
  };

  if (!open) {
    return (
      <KitButton variant="quiet" onClick={() => setOpen(true)} disabled={disabled} className="flex items-center gap-1.5 px-3">
        <WandSparkles className="h-4 w-4" />
        {t('games.playcoins.drawOpen', { defaultValue: 'Draw it for me' })}
      </KitButton>
    );
  }

  return (
    <div data-playcoin-draw className="flex w-full flex-col gap-3">
      <p className="text-[13px] leading-snug text-zinc-400">
        {ready
          ? t('games.playcoins.drawHint', { defaultValue: 'We draw 4 pictures from "{{name}}". Add a style if you like, then tap the one you want.', name: name.trim() })
          : t('games.playcoins.drawNeedName', { defaultValue: 'Type your coin name first, we draw from it.' })}
      </p>
      <div className="flex gap-2">
        <Input
          value={style}
          maxLength={80}
          onChange={(e) => setStyle(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') void draw(); }}
          placeholder={t('games.playcoins.drawStyle', { defaultValue: 'Style, like gold dragon, neon (optional)' })}
          className="min-w-0 flex-1 text-[16px] sm:text-[14px]"
        />
        <KitButton onClick={() => void draw()} disabled={drawing || !ready || disabled} className="flex shrink-0 items-center gap-1.5 px-3">
          {drawing ? <Loader2 className="h-4 w-4 animate-spin" /> : <WandSparkles className="h-4 w-4" />}
          {pictures.length ? t('games.playcoins.drawAgain', { defaultValue: 'Draw again' }) : t('games.playcoins.drawButton', { defaultValue: 'Draw' })}
        </KitButton>
      </div>
      {drawing || pictures.length ? (
        <div className="grid grid-cols-4 gap-2 sm:max-w-[360px]">
          {(drawing ? [0, 1, 2, 3] : pictures).map((pic, i) =>
            typeof pic === 'number' ? (
              <div key={i} className="aspect-square animate-pulse rounded-full bg-white/[0.06]" />
            ) : (
              <button
                key={pic}
                type="button"
                disabled={disabled}
                onClick={() => onPick(pic)}
                aria-pressed={picked === pic}
                aria-label={t('games.playcoins.drawPick', { defaultValue: 'Use picture {{n}}', n: i + 1 })}
                className="relative aspect-square rounded-full transition-transform active:scale-[0.97] disabled:opacity-45"
              >
                <img src={pic} alt="" className={`h-full w-full rounded-full object-cover ${picked && picked !== pic ? 'opacity-60' : ''}`} />
                {picked === pic ? (
                  <span data-keep-white className="absolute bottom-0 right-0 flex h-6 w-6 items-center justify-center rounded-full bg-white text-black">
                    <Check className="h-3.5 w-3.5" strokeWidth={3} />
                  </span>
                ) : null}
              </button>
            ),
          )}
        </div>
      ) : null}
    </div>
  );
}

function MakeCoin({ onMade }: { onMade: (coin: PlayCoin) => void }) {
  const { t } = useTranslation();
  const [seed, setSeed] = useState(randomPlayCoinSeed);
  const [name, setName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [picture, setPicture] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const make = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { coin } = await playCoinCreate({ name: name.trim(), symbol: symbol.trim(), seed, ...(picture ? { picture } : {}) });
      toast.success(t('games.playcoins.made', { defaultValue: '{{name}} is ready. Start mining!', name: coin.name }));
      onMade(coin);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
      <div className="flex flex-col items-center gap-2">
        {picture ? (
          <span className="flex h-32 w-32 items-center justify-center"><img src={picture} alt={t('games.playcoins.pictureAlt', { defaultValue: 'Your coin picture' })} className="h-[104px] w-[104px] rounded-full object-cover" /></span>
        ) : (
          <img src={playCoinArtUrl(seed)} alt={t('games.playcoins.pictureAlt', { defaultValue: 'Your coin picture' })} className="h-32 w-32 object-contain" />
        )}
        <KitButton variant="quiet" onClick={() => { setPicture(null); setSeed(randomPlayCoinSeed()); }} className="flex items-center gap-1.5">
          <Shuffle className="h-4 w-4" />
          {t('games.playcoins.shuffle', { defaultValue: 'New picture' })}
        </KitButton>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <label className="text-[12px] font-semibold text-zinc-400" htmlFor="playcoin-name">{t('games.playcoins.nameLabel', { defaultValue: 'Name' })}</label>
        <Input id="playcoin-name" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder={t('games.playcoins.namePlaceholder', { defaultValue: 'Moon Pebble' })} />
        <label className="mt-1 text-[12px] font-semibold text-zinc-400" htmlFor="playcoin-symbol">{t('games.playcoins.symbolLabel', { defaultValue: 'Symbol' })}</label>
        <Input
          id="playcoin-symbol"
          value={symbol}
          maxLength={6}
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          onChange={(e) => setSymbol(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
          placeholder={t('games.playcoins.symbolPlaceholder', { defaultValue: 'PEBL' })}
        />
        <div className="mt-1 flex"><DrawPictures name={name} picked={picture} onPick={setPicture} disabled={busy} /></div>
        <p className="text-[12px] leading-snug text-zinc-400">{t('games.playcoins.makeRules', { defaultValue: 'One coin per person. 2 to 6 letters for the symbol. Names of real coins and of Riftn are taken.' })}</p>
        <KitButton onClick={() => void make()} disabled={busy || name.trim().length < 2 || symbol.length < 2} className="mt-1 flex items-center justify-center gap-2">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {t('games.playcoins.makeButton', { defaultValue: 'Make my PlayCoin' })}
        </KitButton>
      </div>
    </div>
  );
}

function OwnCoin({ coin, onChange }: { coin: PlayCoin; onChange: (coin: PlayCoin) => void }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const shuffle = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await playCoinSetLook(coin.symbol, { seed: randomPlayCoinSeed() });
      onChange(res.coin);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const applyPicture = async (picture: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await playCoinSetLook(coin.symbol, { picture });
      onChange(res.coin);
      toast.success(t('games.playcoins.drawSaved', { defaultValue: 'New picture saved' }));
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-4">
    <div className="flex items-center gap-4">
      <img src={playCoinArtUrl(coin.art)} alt="" className="h-20 w-20 shrink-0 object-contain" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold text-white">{coin.name} <span className="text-zinc-400">{coin.symbol}</span></p>
        <p className="text-[12px] text-zinc-400">{t('games.playcoins.holders', { defaultValue: '{{formattedCount}} holders', count: coin.holders, formattedCount: num(coin.holders) })}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Link to={`/arcade/playcoins/${coin.symbol}`} data-kit-button="primary" className="inline-flex items-center px-3">{t('games.playcoins.play', { defaultValue: 'Mine it' })}</Link>
          <KitButton variant="quiet" onClick={() => void shuffle()} disabled={busy} className="flex items-center gap-1.5 px-3">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Shuffle className="h-4 w-4" />}
            {t('games.playcoins.shuffle', { defaultValue: 'New picture' })}
          </KitButton>
        </div>
      </div>
    </div>
    <DrawPictures name={coin.name} picked={null} onPick={(pic) => void applyPicture(pic)} disabled={busy} />
    </div>
  );
}

export default function PlayCoinsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { walletAddress, connect } = useAuth();
  const wallet = walletAddress?.toLowerCase() ?? null;
  const queryKey = ['playcoins', wallet];
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey,
    queryFn: () => playCoinsOverview(!!wallet),
    staleTime: 15_000,
  });
  const [, tick] = useState(0);
  // Balances grow with the auto-miners; redraw once a second while any do.
  const growing = !!data?.wallet && [...data.wallet.games, ...data.wallet.playcoins].some((c) => c.perSecond > 0);
  const [loadedAt, setLoadedAt] = useState(() => Date.now());
  useEffect(() => { setLoadedAt(Date.now()); }, [data]);
  useEffect(() => {
    if (!growing) return;
    const timer = window.setInterval(() => tick((n) => n + 1), 1000);
    return () => window.clearInterval(timer);
  }, [growing]);
  const liveBalance = (balance: number, perSecond: number) => balance + (perSecond * (Date.now() - loadedAt)) / 1000;

  const setMine = (coin: PlayCoin) => {
    queryClient.setQueryData<PlayCoinsOverview>(queryKey, (current) => (current ? { ...current, mine: coin } : current));
    void queryClient.invalidateQueries({ queryKey: ['playcoins'] });
  };

  const title = t('games.playcoins.title', { defaultValue: 'PlayCoins' });
  const perSecondLine = (n: number) => (n > 0 ? t('games.playcoins.perSecond', { defaultValue: '+{{n}} a second', n: num(n) }) : undefined);

  return (
    <div className="min-h-screen">
      <SEOHead
        title={t('games.playcoins.seoTitle', { defaultValue: 'PlayCoins: make your own play coin | Riftn' })}
        description={t('games.playcoins.seoDescription', { defaultValue: 'Make your own play coin with a name, a symbol and a generated coin picture, mine it like SillyCoin and send it to friends. Just for fun: PlayCoins have no value.' })}
        image={OG_IMAGE}
        url={PAGE_URL}
      />
      <div className="mx-auto max-w-3xl">
        <PageIsland
          back
          onBack={() => navigate(-1)}
          backFallback="/arcade"
          icon="wallet"
          title={title}
          subtitle={t('games.playcoins.subtitle', { defaultValue: 'Play coins only. No money value.' })}
        />
        <PageBody>
          <div className="flex flex-col gap-3">
            {isLoading ? (
              <PageSection><PageRowsLoading /></PageSection>
            ) : isError && !data ? (
              <PageSection><LoadFailed icon="wallet" onRetry={refetch} size="section" /></PageSection>
            ) : null}

            {!wallet && !isLoading ? (
              <PageSection>
                <PageEmpty
                  icon="wallet"
                  title={t('games.playcoins.signedOutTitle', { defaultValue: 'Your play coins live here' })}
                  body={t('games.playcoins.signedOutBody', { defaultValue: 'Sign in to see your SillyCoins, StreamWich coins and PlayCoins, and to make your own coin.' })}
                  action={<KitButton onClick={() => void connect()}>{t('games.signIn', { defaultValue: 'Sign in' })}</KitButton>}
                />
              </PageSection>
            ) : null}

            {data?.wallet ? (
              <PageSection title={t('games.playcoins.walletTitle', { defaultValue: 'Your play coins' })}>
                <ul className="flex flex-col">
                  {data.wallet.games.map((g) => (
                    <CoinRow
                      key={g.kind}
                      href={GAME_ART[g.kind].href}
                      art={GAME_ART[g.kind].art}
                      round
                      title={g.name}
                      sub={g.kind === 'sillycoin' ? t('games.playcoins.sillySub', { defaultValue: 'The first play coin' }) : t('games.playcoins.wichSub', { defaultValue: 'Earned by streaming' })}
                      value={num(liveBalance(g.balance, g.perSecond))}
                      valueSub={perSecondLine(g.perSecond)}
                    />
                  ))}
                  {data.wallet.playcoins.map((c) => (
                    <CoinRow
                      key={c.symbol}
                      href={`/arcade/playcoins/${c.symbol}`}
                      art={playCoinArtUrl(c.art)}
                      title={<>{c.name}{sameCoinName(c.name, c.symbol) ? null : <span className="ml-1 font-normal text-zinc-400">{c.symbol}</span>}</>}
                      sub={c.mine ? t('games.playcoins.yourCoin', { defaultValue: 'Your coin' }) : undefined}
                      value={num(liveBalance(c.balance, c.perSecond))}
                      valueSub={perSecondLine(c.perSecond)}
                    />
                  ))}
                </ul>
              </PageSection>
            ) : null}

            {wallet && data ? (
              <PageSection title={data.mine ? t('games.playcoins.yourCoinTitle', { defaultValue: 'Your PlayCoin' }) : t('games.playcoins.makeTitle', { defaultValue: 'Make your PlayCoin' })}>
                {data.mine ? <OwnCoin coin={data.mine} onChange={setMine} /> : <MakeCoin onMade={(coin) => { setMine(coin); navigate(`/arcade/playcoins/${coin.symbol}`); }} />}
              </PageSection>
            ) : null}

            {data ? (
              <PageSection title={t('games.playcoins.boardTitle', { defaultValue: 'Most held PlayCoins' })}>
                {data.leaderboard.length ? (
                  <ol className="flex flex-col">
                    {data.leaderboard.map((c) => (
                      <CoinRow
                        key={c.symbol}
                        href={`/arcade/playcoins/${c.symbol}`}
                        art={playCoinArtUrl(c.art)}
                        title={<><span className="mr-2 tabular-nums text-zinc-500">{c.rank}</span>{c.name}{sameCoinName(c.name, c.symbol) ? null : <span className="ml-1 font-normal text-zinc-400">{c.symbol}</span>}</>}
                        sub={t('games.playcoins.madeBy', { defaultValue: 'Made by {{name}}', name: nameOf(c.creator) })}
                        value={num(c.holders)}
                        valueSub={t('games.playcoins.holdersShort', { defaultValue: 'holders' })}
                      />
                    ))}
                  </ol>
                ) : (
                  <p className="text-[13px] text-zinc-400">{t('games.playcoins.boardEmpty', { defaultValue: 'No PlayCoins yet. Make the first one.' })}</p>
                )}
              </PageSection>
            ) : null}

            {/* With the page, not before it: under the spinner it sat mid-screen and
                was pushed a screen down when the lists arrived. */}
            {isLoading ? null : <p data-scene-pane className="px-1 text-center text-[12px] leading-relaxed text-zinc-400">
              {t('games.playcoins.disclaimer', { defaultValue: 'PlayCoins are just for fun and have no value. They are not a cryptocurrency, never touch your wallet, and cannot be bought, sold or cashed out.' })}
            </p>}
          </div>
        </PageBody>
      </div>
    </div>
  );
}
