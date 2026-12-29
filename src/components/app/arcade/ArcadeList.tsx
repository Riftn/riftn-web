/**
 * Every game as a plain list: for a device without 3D, and for anyone who
 * would rather not walk. Makers look after their own games here.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { ArcadeListLoading } from './ArcadeListLoading';
import { BadgedName } from '@/components/app/BadgedName';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import Hidden from '@/components/ui/cut-icons/hidden';
import Visibility from '@/components/ui/cut-icons/visibility';
import { ARCADE_GAMES } from '@/config/arcade-games';
import { useWalletProfiles } from '@/hooks/use-wallet-profiles';
import { fetchArcadeBuilds } from '@/lib/builder/arcade';
import { profilePath } from '@/lib/profile-path';
import { useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utils';
import { ArcadePricing } from '@/pages/app/ArcadePricing';
import { ArcadeLeaderboard } from './ArcadeLeaderboard';
import { ArcadeFilters, ArcadeFilterSheet, ArcadeFinderBar, NoGames, useArcadeFinder, Ways } from './ArcadeFinder';
import { useArcadeListing, type ArcadeMaker, type ArcadePlace } from './arcade-places';
import './arcade-list.css';

/** The games that are a competition, in registry order. */
const RANKED_GAMES = ARCADE_GAMES.filter((game) => game.leaderboard);

/** The maker, the way a post shows its author. */
function Maker({ maker }: { maker: ArcadeMaker }) {
  const who = (
    <>
      <Avatar className="size-9 shrink-0">
        <AvatarImage src={maker.avatar} alt="" className="object-cover" />
        <AvatarFallback aria-hidden="true" className="text-xs text-muted-foreground">{maker.name.slice(0, 1).toUpperCase()}</AvatarFallback>
      </Avatar>
      <span className="flex min-w-0 flex-col">
        <BadgedName className="text-sm font-semibold leading-5 text-white" address={maker.address} username={maker.username} badgeBalance={maker.badgeBalance} badgeLock={maker.badgeLock}>{maker.name}</BadgedName>
        {maker.handle && <span className="truncate text-xs leading-4 text-zinc-300">@{maker.handle}</span>}
      </span>
    </>
  );
  const look = 'flex min-h-11 min-w-0 items-center gap-3 self-start';
  if (maker.username) return <Link to={profilePath(maker.username)} className={look}>{who}</Link>;
  if (maker.profileUrl) return <a href={maker.profileUrl} target="_blank" rel="noopener noreferrer" className={look}>{who}</a>;
  return <span className={look}>{who}</span>;
}

function Game({ place, first }: { place: ArcadePlace; first: boolean }) {
  const { t } = useTranslation();
  const change = useArcadeListing();
  const { listing } = place;
  const action = listing && t(listing.hidden ? 'arcade.showListing' : 'arcade.hideListing');
  const more: [string, string][] = [];
  if (place.manualHref) more.push([place.manualHref, t('games.chestard.howTitle', { defaultValue: 'How to play' })]);
  if (place.onlineHref) more.push([place.onlineHref, t('copy.339071395687', { defaultValue: 'Wager' })]);
  if (place.slowHref) more.push(
    [place.slowHref, t('games.chess.slowButton', { defaultValue: 'Days per move, vs a friend' })],
    [`${place.slowHref}?play=computer`, t('games.chess.pickButton', { defaultValue: 'Pick your move, vs computer' })],
  );
  const face = (
    <>
      <span className="block aspect-video overflow-hidden rounded-lg bg-black">
        <img src={place.art} alt="" width={1280} height={720} loading={first ? 'eager' : 'lazy'} decoding="async" style={place.focus && { objectPosition: `${place.focus[0] * 100}% ${place.focus[1] * 100}%` }}
          className="h-full w-full object-cover transition-transform duration-500 [@media(hover:hover)]:group-hover:scale-[1.03]" />
      </span>
      <span data-on-scene className="flex flex-col gap-0.5">
        <span className="text-base font-semibold leading-tight text-white">{place.title}</span>
        <span className="text-[13px] leading-snug text-zinc-300">{place.line}</span>
        <Ways id={place.id} className="mt-1" />
        {place.memory?.heavy && <span className="text-xs leading-[18px] text-amber-300">{t('arcade.heavyGame', 'For a strong gaming computer')}</span>}
      </span>
    </>
  );
  return (
    <li data-game-card data-page-bento className="flex min-w-0 flex-col gap-3 rounded-2xl">
      {place.soon ? <div className="flex flex-col gap-3">{face}</div> : <Link to={place.href} state={{ from: 'arcade' }} target={place.external ? '_blank' : undefined} rel={place.external ? 'noopener noreferrer' : undefined}
        className="group flex flex-col gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40">{face}</Link>}
      <div data-on-scene className="flex flex-col gap-1">
        <span className="text-xs leading-4 text-zinc-300">{place.by}</span>
        <Maker maker={place.maker} />
        {place.price && <span className="text-[13px] font-semibold leading-5 text-white">{place.price}</span>}
        {more.length > 0 && (
          <div className="flex flex-wrap gap-x-4">
            {more.map(([href, words]) => <Link key={href} to={href} className="inline-flex min-h-11 items-center text-[13px] font-semibold text-white underline-offset-4 hover:underline">{words}</Link>)}
          </div>
        )}
      </div>
      {listing?.editable && (
        <div className="space-y-2">
          <ArcadePricing slug={listing.slug} />
          <Button type="button" variant="secondary" className="min-h-11 max-w-full whitespace-normal" loading={change.isPending}
            aria-label={t('arcade.listingActionLabel', { action, game: place.title })} onClick={() => change.mutate({ slug: listing.slug, hidden: !listing.hidden })}>
            {!change.isPending && (listing.hidden ? <Visibility aria-hidden /> : <Hidden aria-hidden />)}
            {action}
          </Button>
          <p className="text-[13px] text-muted-foreground">{t('arcade.listingHint')}</p>
        </div>
      )}
    </li>
  );
}

/**
 * Games people made with Builder in their @assistant chat and published to
 * the Arcade. Each opens in the app store's player (/apps/<slug>).
 */
function BuilderShelf() {
  const { t } = useTranslation();
  const { data: builds = [] } = useQuery({
    queryKey: ['arcade-builds'],
    queryFn: () => fetchArcadeBuilds(),
    staleTime: 60_000,
  });
  const profiles = useWalletProfiles(builds.map((b) => b.owner_wallet ?? ''));
  if (!builds.length) return null;
  return (
    <section data-arcade-builder-shelf aria-labelledby="arcade-made-with-builder" className="min-w-0">
      <h2 data-on-scene id="arcade-made-with-builder" className="mb-2 text-sm font-semibold text-white">
        {t('builderSpace.shelfTitle', 'Made with Builder')}
      </h2>
      <ul className="-mx-1 flex min-w-0 snap-x snap-proximity gap-3 overflow-x-auto overscroll-x-contain p-1">
        {builds.map((build) => {
          const owner = build.owner_wallet ? profiles[build.owner_wallet.toLowerCase()] : undefined;
          const by = owner?.username ? `@${owner.username}` : owner?.displayName || null;
          return (
            <li key={build.id} className="flex min-w-0 shrink-0 basis-[44%] snap-start sm:basis-[calc(25%_-_0.5625rem)]">
              <Link
                to={`/apps/${build.slug}?from=arcade`}
                data-feed-item
                data-arcade-card
                className="group flex flex-1 flex-col gap-2 overflow-hidden rounded-2xl bg-zinc-900 p-3 ring-1 ring-white/[0.06] transition-colors [@media(hover:hover)]:hover:ring-white/[0.14]"
              >
                <span className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl bg-black">
                  {build.icon_url ? (
                    <img src={build.icon_url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                  ) : (
                    <span aria-hidden className="text-3xl font-semibold text-zinc-400">{build.name.slice(0, 1).toUpperCase()}</span>
                  )}
                </span>
                <span className="truncate text-sm font-semibold text-white">{build.name}</span>
                {by && <span className="-mt-1.5 truncate text-xs text-zinc-400">{by}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default function ArcadeList({ places, pending, failed, wallet }: { places: ArcadePlace[]; pending: boolean; failed: boolean; wallet: string | null }) {
  const { t } = useTranslation();
  const finder = useArcadeFinder(places);
  const wide = useMediaQuery('(min-width: 1280px)');
  const [filtering, setFiltering] = useState(false);
  const [board, setBoard] = useState(RANKED_GAMES[0]?.slug ?? '');
  // Which games are listed decides the rows: without the answer one came in late and pushed the rest down.
  if (pending) return <ArcadeListLoading />;
  return (
    <div className="space-y-8">
      {failed && <p role="status" className="text-sm text-muted-foreground">{t('arcade.listingsLoadError')}</p>}
      <div className="flex min-w-0 items-start gap-6">
        {wide && <div data-game-card data-page-bento data-on-scene className="w-[270px] shrink-0 rounded-2xl"><ArcadeFilters finder={finder} /></div>}
        <div className="min-w-0 flex-1 space-y-6">
          <ArcadeFinderBar finder={finder} onFilters={wide ? undefined : () => setFiltering(true)} />
          {finder.found.length ? (
            <ul className={cn('grid gap-x-5 gap-y-8 sm:grid-cols-2', !wide && 'xl:grid-cols-3')}>
              {finder.found.map((place, index) => <Game key={place.id} place={place} first={index < 3} />)}
            </ul>
          ) : <NoGames finder={finder} />}
        </div>
      </div>
      {!wide && <ArcadeFilterSheet finder={finder} open={filtering} onOpen={setFiltering} />}
      <BuilderShelf />

      {RANKED_GAMES.length > 0 ? (
        <section data-feed-item data-kit-section className="bg-zinc-900/60 p-4 ring-1 ring-white/[0.06]">
          <div className="mb-3 flex flex-wrap gap-1.5">
            {RANKED_GAMES.map((game) => (
              <button
                key={game.slug}
                type="button"
                onClick={() => setBoard(game.slug)}
                aria-pressed={board === game.slug}
                data-filter-chip
                data-active={board === game.slug ? 'true' : 'false'}
                className={
                  board === game.slug
                    ? 'rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-black'
                    : 'rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-300 transition-colors hover:bg-zinc-700'
                }
              >
                {game.title}
              </button>
            ))}
          </div>
          <ArcadeLeaderboard slug={board} wallet={wallet} limit={10} />
        </section>
      ) : null}
    </div>
  );
}
