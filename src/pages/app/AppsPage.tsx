import { useSurfaceDraft } from '@/hooks/use-surface-draft';
/**
 * `/apps` — the mini app store.
 *
 * Lists apps whose review tier is `listed` or `verified`. Unlisted apps still
 * open from a shared link (marked "Unreviewed" in the player) but never
 * appear here. Ranking arrives with miniapp-rank; until then the order is
 * alphabetical, which at least is not a secret.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BadgeCheck, Code2 } from "lucide-react";
import Blocks from "@/components/ui/cut-icons/apps";

import Search from "@/components/ui/cut-icons/search";

import { SEOHead } from '@/components/SEOHead';
import { IslandAction, KitButton, PageBody, PageIsland, usePhonePill } from '@/components/app/page-kit/PageKit';
import { useImmersivePage } from '@/components/app/navigation/ImmersiveSearch';
import { fetchAddedApps, fetchLatestScores, fetchListedApps, removeApp, type AddedApp, type MiniAppListing, type AppScore } from '@/lib/miniapp/registry';
import { useAuth } from '@/contexts/AuthContext';
import { SYSTEM_LIGHT, useAppTheme } from '@/contexts/ThemeContext';
import { toast } from 'sonner';
import { ARCADE_GAMES } from '@/config/arcade-games';
import { smallArt } from '@/components/app/arcade/arcade-view';
import { fitImage } from '@/lib/media-url';

/** The wall: every app is one 16:9 cover with its name under it. */
const WALL = 'grid grid-cols-2 gap-x-3 gap-y-5 md:grid-cols-3';
const WALL_BOXED = 'grid grid-cols-2 gap-2 md:grid-cols-3 lg:gap-3';
/** Apps you added stay a compact row, because each one carries a Remove button. */
const ROW = 'flex min-w-0 items-center gap-3 rounded-2xl bg-zinc-900/60 p-3 ring-1 ring-inset ring-white/[0.1]';
const ICON_BUTTON =
  'flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-zinc-300 transition-colors [@media(hover:hover)]:hover:bg-white/10 [@media(hover:hover)]:hover:text-white';
/** The glass card used on every theme with a live background. */
const CARD = 'rounded-2xl bg-zinc-900/60 ring-1 ring-inset ring-white/[0.06]';
const HEADING = 'mb-2.5 px-1 text-sm font-semibold text-white';

interface AppTileItem {
  key: string;
  to: string;
  name: string;
  blurb: string;
  art: string | null;
  /** Full captures fill the cover; a square app icon sits in the middle of a blurred copy of itself. */
  wide?: boolean;
  verified?: boolean;
  category: string | null;
  search: string;
}

function Cover({ app, boxed }: { app: AppTileItem; boxed: boolean }) {
  return (
    <Link
      to={app.to}
      data-app-tile
      data-kit-section={boxed ? '' : undefined}
      className={`group block min-w-0 rounded-2xl transition-opacity active:opacity-85 ${boxed ? `${CARD} p-2` : ''}`}
    >
      <div data-on-media className={`relative aspect-video overflow-hidden bg-zinc-900 ${boxed ? 'rounded-lg' : 'rounded-2xl'}`}>
        {!app.art ? (
          <Blocks className="absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-1/2 text-zinc-500" />
        ) : app.wide ? (
          <img
            src={smallArt(app.art) ?? app.art}
            alt=""
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-300 motion-reduce:transition-none [@media(hover:hover)]:group-hover:scale-[1.03]"
          />
        ) : (
          <>
            <img src={fitImage(app.art, 60)} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full scale-125 object-cover blur-2xl brightness-50" />
            <img src={fitImage(app.art, 64)} alt="" loading="lazy" decoding="async" className="absolute left-1/2 top-1/2 h-16 w-16 -translate-x-1/2 -translate-y-1/2 rounded-2xl object-cover" />
          </>
        )}
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-inset ring-white/[0.14]" />
      </div>
      <div className={boxed ? 'px-1 pb-1 pt-2.5' : 'px-1 pt-2.5'}>
        <p className="flex min-w-0 items-center gap-1 text-sm font-semibold text-white">
          <span className="truncate">{app.name}</span>
          {app.verified ? <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-sky-400" /> : null}
        </p>
        <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-zinc-400 [overflow-wrap:anywhere]">{app.blurb}</p>
      </div>
    </Link>
  );
}

function listedTile(app: MiniAppListing): AppTileItem {
  return {
    key: app.id,
    to: `/apps/${app.slug}?from=store`,
    name: app.name,
    blurb: app.subtitle ?? app.domain,
    art: app.icon_url,
    verified: app.tier === 'verified',
    category: app.category,
    search: [app.name, app.subtitle, app.description, app.domain].filter(Boolean).join(' ').toLowerCase(),
  };
}

export default function AppsPage() {
  const { t } = useTranslation();
  const [apps, setApps] = useState<MiniAppListing[] | null>(null);
  const { walletAddress } = useAuth();
  const [added, setAdded] = useState<AddedApp[]>([]);
  useEffect(() => {
    let live = true;
    fetchAddedApps(walletAddress).then((rows) => {
      if (live) setAdded(rows);
    });
    return () => {
      live = false;
    };
  }, [walletAddress]);
  const remove = async (slug: string) => {
    try {
      await removeApp(slug);
      setAdded((rows) => rows.filter((r) => r.miniapp_apps?.slug !== slug));
      toast.success(t('miniApps.store.removed'));
    } catch (error) {
      toast.error((error as Error).message);
    }
  };
  const [query, setQuery] = useSurfaceDraft("pages/app/AppsPage.tsx:query", '');
  const [category, setCategory] = useState('all');
  const [scores, setScores] = useState<Map<string, AppScore>>(new Map());
  useEffect(() => {
    let live = true;
    fetchLatestScores().then((map) => {
      if (live) setScores(map);
    });
    return () => {
      live = false;
    };
  }, []);
  const builtIn = useMemo<AppTileItem[]>(
    () => [
      {
        key: 'binary-metal',
        to: '/music/binary-metal',
        art: '/og/music-binary-metal.jpg',
        wide: true,
        name: t('binaryMetal.title'),
        blurb: t('binaryMetal.cardBlurb'),
        category: 'music',
        search: `${t('binaryMetal.title')} ${t('binaryMetal.cardBlurb')}`.toLowerCase(),
      },
      ...ARCADE_GAMES.map((game) => ({
        key: game.slug,
        to: `/arcade/${game.slug}`,
        art: game.art,
        wide: true,
        name: game.title,
        blurb: game.tagline,
        category: 'games',
        search: `${game.title} ${game.tagline} ${game.description}`.toLowerCase(),
      })),
    ],
    [t],
  );
  const tiles = useMemo(() => {
    // Ranked by the published nightly score; apps it has not scored yet
    // (new listings) follow in name order.
    const rankOf = (id: string) => scores.get(id)?.rank ?? Number.MAX_SAFE_INTEGER;
    const listed = [...(apps ?? [])]
      .sort((a, b) => rankOf(a.id) - rankOf(b.id) || a.name.localeCompare(b.name))
      .map(listedTile);
    return [...builtIn, ...listed];
  }, [apps, builtIn, scores]);
  const categories = useMemo(
    () => [...new Set(tiles.map((a) => a.category).filter((c): c is string => Boolean(c)))].sort(),
    [tiles],
  );
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tiles.filter((a) => (category === 'all' || a.category === category) && (!q || a.search.includes(q)));
  }, [tiles, query, category]);
  const rising = useMemo(() => (apps ?? []).filter((a) => scores.get(a.id)?.is_new), [apps, scores]);
  const navigate = useNavigate();
  const phone = usePhonePill();
  const immersive = useImmersivePage();
  const { theme, themeChoice } = useAppTheme();
  // Only dark System drops the page pill, and only the flat themes drop the cards:
  // everywhere else words sit on a moving background and need the glass behind them.
  const pill = phone || theme !== 'system' || themeChoice === SYSTEM_LIGHT;
  const boxed = theme !== 'system' && !immersive;
  const [searchOpen, setSearchOpen] = useState(Boolean(query));
  const pickCategory = (next: string, tab: HTMLElement) => {
    setCategory(next);
    const row = tab.parentElement;
    row?.scrollTo({ left: tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2, behavior: 'smooth' });
  };
  const buildLabel = t('miniApps.store.buildCta');
  const searchField = (autoFocus: boolean) => (
    <div data-search-surface className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-3">
      <Search className="h-4 w-4 shrink-0 text-zinc-400" />
      <input
        data-bare-field
        type="search"
        autoFocus={autoFocus}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return;
          setQuery('');
          setSearchOpen(false);
        }}
        onBlur={() => {
          if (!query.trim()) setSearchOpen(false);
        }}
        placeholder={t('miniApps.store.search')}
        aria-label={t('miniApps.store.search')}
        className="h-10 min-w-0 flex-1 border-0 bg-transparent p-0 text-start text-base leading-5 text-white placeholder:text-zinc-400 focus:outline-none lg:text-sm"
      />
    </div>
  );
  // A failed read is kept apart from an empty store: it gets a retry, and a
  // list already on screen stays put.
  const [failed, setFailed] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const load = useCallback(() => {
    fetchListedApps().then((rows) => {
      if (!mounted.current) return;
      setFailed(rows === null);
      setApps((prev) => rows ?? prev ?? []);
    });
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  return (
    <div data-apps-page className="min-h-screen">
      <SEOHead
        title={t('miniApps.store.seoTitle')}
        description={t('miniApps.store.seoDescription')}
        url="https://riftn.com/apps"
        image="https://riftn.com/og/apps.jpg"
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: 'Riftn Apps',
          url: 'https://riftn.com/apps',
          hasPart: (apps ?? []).map((app) => ({
            '@type': 'SoftwareApplication',
            name: app.name,
            url: `https://riftn.com/apps/${app.slug}`,
            applicationCategory: app.category ?? 'WebApplication',
          })),
        }}
      />

      {pill ? (
        <PageIsland
          className="mx-auto max-w-4xl"
          icon={<Blocks className="h-7 w-7 shrink-0 text-white" />}
          title={t('miniApps.store.title')}
          actions={
            <IslandAction label={buildLabel} onClick={() => navigate('/apps/dev')}>
              <Code2 className="h-[18px] w-[18px]" />
            </IslandAction>
          }
        />
      ) : null}

      <PageBody className="mx-auto max-w-4xl">
        {/* The body drops the gap between its own children on System, so the page keeps its own rhythm. */}
        <div className="space-y-4">
        <div data-kit-section={boxed ? '' : undefined} className={boxed ? `${CARD} overflow-hidden px-3 pt-2` : undefined}>
          {pill ? (
            <div className="flex">{searchField(false)}</div>
          ) : (
            <div className="flex h-12 items-center gap-2 ps-1">
              <h1 className="text-[22px] font-semibold leading-none text-white">{t('miniApps.store.title')}</h1>
              <div className="flex min-w-0 flex-1 justify-end">
                {searchOpen ? (
                  <div className="flex w-full max-w-xs">{searchField(!query)}</div>
                ) : (
                  <button type="button" title={t('miniApps.store.search')} aria-label={t('miniApps.store.search')} onClick={() => setSearchOpen(true)} className={ICON_BUTTON}>
                    <Search className="h-[18px] w-[18px]" />
                  </button>
                )}
              </div>
              <button type="button" title={buildLabel} aria-label={buildLabel} onClick={() => navigate('/apps/dev')} className={ICON_BUTTON}>
                <Code2 className="h-[18px] w-[18px]" />
              </button>
            </div>
          )}
          <div data-chat-tabs data-tabs-flush role="tablist" className="scrollbar-hide flex overflow-x-auto border-b border-[color-mix(in_srgb,currentColor_10%,transparent)] pt-1 -mx-2">
            {['all', ...categories].map((c) => (
              <button key={c} type="button" role="tab" data-chat-tab aria-selected={category === c} onClick={(e) => pickCategory(c, e.currentTarget)}>
                {c === 'all' ? t('miniApps.store.all') : t(`miniApps.category.${c}`)}
              </button>
            ))}
          </div>
        </div>

        {!query && category === 'all' && added.length > 0 ? (
          <section>
            <h2 className={HEADING}>{t('miniApps.store.yourApps')}</h2>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {added.map((row) =>
                row.miniapp_apps ? (
                  <div key={row.app_id} data-kit-section={boxed ? '' : undefined} className={ROW}>
                    <Link to={`/apps/${row.miniapp_apps.slug}?from=store`} className="flex min-w-0 flex-1 items-center gap-3">
                      {row.miniapp_apps.icon_url ? (
                        <img src={row.miniapp_apps.icon_url} alt="" loading="lazy" decoding="async" className="h-11 w-11 shrink-0 rounded-[10px] object-cover" />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-zinc-800">
                          <Blocks className="h-5 w-5 text-zinc-500" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-white">{row.miniapp_apps.name}</p>
                        <p className="mt-0.5 truncate text-xs text-zinc-400">
                          {row.notifications_on ? t('miniApps.store.notificationsOn') : row.miniapp_apps.domain}
                        </p>
                      </div>
                    </Link>
                    <button
                      type="button"
                      onClick={() => void remove(row.miniapp_apps!.slug)}
                      className="shrink-0 rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-700"
                    >
                      {t('miniApps.store.remove')}
                    </button>
                  </div>
                ) : null,
              )}
            </div>
          </section>
        ) : null}

        {!query && category === 'all' && rising.length > 0 ? (
          <section>
            <h2 className={HEADING}>{t('miniApps.store.rising')}</h2>
            <div className={boxed ? WALL_BOXED : WALL}>
              {rising.map((app) => (
                <Cover key={app.id} app={listedTile(app)} boxed={boxed} />
              ))}
            </div>
          </section>
        ) : null}

        {visible.length > 0 || apps === null ? (
          <div className={boxed ? WALL_BOXED : WALL}>
            {visible.map((app) => (
              <Cover key={app.key} app={app} boxed={boxed} />
            ))}
            {apps === null ? (
              <div aria-hidden="true" className="min-w-0">
                <div className="theme-skeleton aspect-video rounded-2xl" />
                <div className="space-y-2 px-1 pt-3">
                  <div className="theme-skeleton h-3.5 w-24 max-w-full rounded" />
                  <div className="theme-skeleton h-3 w-40 max-w-full rounded" />
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <p data-kit-section={boxed ? '' : undefined} className={`text-sm text-zinc-400 ${boxed ? `${CARD} p-3` : ''}`}>{t('miniApps.store.noMatch')}</p>
        )}

        {apps?.length === 0 && failed ? (
          <div role="alert" data-kit-section={boxed ? '' : undefined} className={`flex items-center justify-between gap-3 ${boxed ? `${CARD} p-3` : ''}`}>
            <p className="text-sm text-zinc-400">{t('common.failedToLoad')}</p>
            <KitButton
              variant="quiet"
              onClick={() => {
                setApps(null);
                load();
              }}
            >
              {t('common.retry')}
            </KitButton>
          </div>
        ) : null}
        </div>
      </PageBody>
    </div>
  );
}
