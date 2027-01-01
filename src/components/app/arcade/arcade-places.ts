import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ARCADE_GAMES } from '@/config/arcade-games';
import { factsOf, HEAVY, originalsFirst, WAYS, type Way } from '@/config/arcade-finder';
import { COCHRANIZ3R, groupArcadeGames } from '@/config/arcade-creators';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import { getArcadeListings, setArcadeListing, type ArcadeListingState } from '@/lib/api/dehub/games';
import { getPremiumAmong } from '@/lib/api/dehub/premium';
import { getAccountSummariesByUsernames } from '@/lib/api/dehub/users';
import { formatCount } from '@/lib/format-count';
import { buildAvatarUrl } from '@/lib/media-url';
import { premiumMarkUrl, type PremiumLook } from '@/lib/name-badge-layout';
import { getBadgeUrl, parseBadgeLock, type BadgeLock } from '@/lib/staking-badges';
import { scene } from '@/pages/square/season';

/** Arcade entries with their own routes outside the embedded-game registry. */
const LINK_GAMES = [
  {
    href: '/arcade/poker', listingSlug: 'poker', creator: { username: 'usd' }, art: '/arcade/poker.webp',
    titleKey: 'games.poker.title', title: 'Poker',
    blurbKey: 'games.poker.cardBlurb', blurb: "Hold'em and Omaha with free chips. Open a room, chat at the table and check the shuffle yourself.",
  },
  {
    href: '/arcade/okey', listingSlug: 'okey', creator: { username: 'galatasaray' }, art: '/arcade/okey.webp',
    titleKey: 'games.okey.title', title: 'Okey 101',
    blurbKey: 'games.okey.cardBlurb', blurb: 'Four seats for friends, bots fill the rest. Open tables or lock one with a password.',
  },
  {
    href: '/arcade/sillycoin', listingSlug: 'sillycoin', creator: COCHRANIZ3R, art: '/og/arcade-sillycoin.jpg',
    titleKey: 'games.sillycoin.title', title: 'SillyCoin',
    blurbKey: 'games.sillycoin.cardBlurb', blurb: 'Tap to mine, buy upgrades, send coins to friends. Just for fun, no value.',
  },
  {
    href: '/arcade/streamwich', listingSlug: 'streamwich', creator: COCHRANIZ3R, art: '/og/arcade-streamwich.jpg',
    titleKey: 'games.streamwich.title', title: 'StreamWich',
    blurbKey: 'games.streamwich.cardBlurb', blurb: 'Earn a coin every second you stream. Boost, buy skins, feed your pet, send to friends. No value.',
  },
  {
    href: '/app/playcoins', listingSlug: 'playcoins', creator: COCHRANIZ3R, art: '/og/arcade-playcoins.jpg',
    titleKey: 'games.playcoins.cardTitle', title: 'Make a PlayCoin',
    blurbKey: 'games.playcoins.cardBlurb', blurb: 'Name your own play coin, get a coin picture, mine it like SillyCoin and send it to friends. No value.',
  },
  {
    href: '/arcade/chestard', listingSlug: 'chestard', creator: COCHRANIZ3R, art: '/arcade/chestard.webp',
    titleKey: 'games.chestard.title', title: 'Chestard',
    blurbKey: 'games.chestard.cardBlurb', blurb: 'Roll the die, drop the checker, clear the bottom row. Retro arcade with a top 10.',
  },
  {
    href: '/arcade/splurge', listingSlug: 'splurge', creator: COCHRANIZ3R, art: '/arcade/splurge.webp',
    titleKey: 'games.splurge.title', title: 'Splurge',
    blurbKey: 'games.splurge.cardBlurb', blurb: 'Get a random budget and dream up what to buy in Modern or CRT.',
  },
  {
    href: '/arcade/gratitude', listingSlug: 'gratitude', creator: COCHRANIZ3R, art: '/og/arcade-gratitude.jpg',
    titleKey: 'games.gratitude.title', title: 'Gratitude pen pals',
    blurbKey: 'games.gratitude.cardBlurb', blurb: 'Take turns saying what you are grateful for. No repeats. Miss your turn and they win.',
  },
  {
    href: '/arcade/spend', listingSlug: 'spend', creator: COCHRANIZ3R, art: '/og/arcade-spend.jpg',
    titleKey: 'games.spend.title', title: 'SPEND!',
    blurbKey: 'games.spend.cardBlurb', blurb: 'Roll the die and dream up a purchase. Play by correspondence, at a live table, or against the computer.',
  },
  {
    href: 'https://frostline-tatry.onrender.com/', listingSlug: 'frostline', creator: { username: 'mimiking' }, art: '/arcade/frostline.jpg',
    titleKey: 'games.frostline.title', title: 'Frostline',
    blurbKey: 'games.frostline.cardBlurb', blurb: 'Outrun an avalanche on a snowboard, solo or with a friend. Opens in a new tab.',
  },
] as const;

/** On the street before they open: a building with its picture, and no way in yet. */
const SOON_GAMES = [
  {
    soon: 'last-chad-standing', creator: 'riftn', art: '/arcade/last-chad-standing-2.webp', title: 'Last Chad Standing',
    lineKey: 'arcade.lastChadLine', line: 'A one of a kind fighting game.',
  },
] as const;

/** The town hall square: a page of its own, at the far end of the street. */
export const SQUARE = { slug: 'square', creator: 'riftn' } as const;

/** Riftn HQ: the 3D office behind Build. */
export const HQ = { slug: 'hq', creator: 'riftn' } as const;

const GROUPS = groupArcadeGames([SQUARE, HQ, ...LINK_GAMES, ...SOON_GAMES, ...ARCADE_GAMES]);
const USERNAMES = ['riftn', ...GROUPS.flatMap((group) => group.username ?? [])];

/** A picture without words on it, for the games whose card art carries their name. */
const CLEAN_ART: Record<string, string> = { faultline: '/arcade/faultline.webp' };
/** What stays in view when the picture is cropped. */
const FOCUS: Record<string, readonly [number, number]> = {
  'tide-crown': [0.3, 0.5], 'street-slayer': [0.6, 0.6], 'claude-of-duty': [0.5, 0.5], 'kings-gambit': [0.5, 0.4], 'gods-eye': [0.6, 0.5],
  'home-for-christmas': [0.4, 0.55], smashed: [0.55, 0.5], 'last-chad-standing': [0.52, 0.4], hq: [0.5, 0.45],
};

/** The games whose maker can ask tokens for a start. */
export const PRICED = ['okey', 'gratitude', 'spend', 'chestard'];

export interface ArcadeMaker {
  name: string;
  /** Without the @. Riftn accounts and outside makers both have one. */
  handle?: string;
  username?: string;
  profileUrl?: string;
  address?: string;
  avatar?: string;
  badge?: string;
  badgeBalance?: number | null;
  badgeLock?: BadgeLock | null;
}

/** A way to play, and what it is called. */
export type WayWords = readonly [Way, string];

export interface ArcadePlace {
  id: string;
  title: string;
  line: string;
  /** The game in a few words, for the machines. */
  about: string;
  /** "16 GB RAM": the memory a computer needs for it. */
  memory?: { words: string; heavy: boolean };
  action: string;
  href: string;
  external?: boolean;
  /** Not open yet: its button says so and goes nowhere. */
  soon?: boolean;
  art: string;
  focus?: readonly [number, number];
  end?: boolean;
  /** A game we made ourselves: it carries the Riftn Originals logo. */
  original?: boolean;
  maker: ArcadeMaker;
  /** "Created by", over the maker. */
  by: string;
  /** "Price: Free", or what a game costs. Missing while that is not known. */
  price?: string;
  /** The same without "Price:", for the machines. */
  cost?: string;
  /** Single player, Multiplayer, Online: all that apply, in that order. */
  ways: WayWords[];
  manualHref?: string;
  onlineHref?: string;
  slowHref?: string;
  /** Set for the games whose maker decides whether they are listed. */
  listing?: { slug: string; hidden: boolean; editable: boolean };
}

const LISTINGS = ['arcade-listings'];

/** The list as it was last time, so the street never waits for a slow answer. The new one takes its place when it comes. */
const KEPT = 'riftn.arcade.listings';
const lastListings = (): ArcadeListingState | undefined => {
  try {
    const kept = JSON.parse(localStorage.getItem(KEPT) ?? 'null') as ArcadeListingState | null;
    return Array.isArray(kept?.hidden) && Array.isArray(kept?.editable) ? kept : undefined;
  } catch { return undefined; }
};

/** Everything there is to play, in street order (the square closes the road), with its maker as the feed shows them. */
export function useArcadePlaces(wallet: string | null) {
  const { t } = useTranslation();
  const kids = useKidsModeLock();
  const listings = useQuery({
    queryKey: [...LISTINGS, wallet],
    queryFn: async () => {
      const found = await getArcadeListings(Boolean(wallet));
      try { if (!wallet) localStorage.setItem(KEPT, JSON.stringify(found)); } catch { /* a full or private window asks again next time */ }
      return found;
    },
    // Signed in, some games are yours to hide, so that list is always asked for.
    initialData: () => wallet ? undefined : lastListings(),
    initialDataUpdatedAt: 0,
    staleTime: 0,
    // However long a game lasts, the street behind it still has its list.
    gcTime: Infinity,
    refetchOnWindowFocus: true,
  });
  const { data: people = [] } = useQuery({
    queryKey: ['arcade-creator-profiles', USERNAMES],
    queryFn: async () => {
      const found = await getAccountSummariesByUsernames(USERNAMES);
      const looks = await getPremiumAmong(found.map((one) => one.address.toLowerCase())).catch(() => new Map<string, PremiumLook>());
      return found.map((one) => ({ ...one, premium: looks.get(one.address.toLowerCase()) }));
    },
    staleTime: 5 * 60_000,
  });

  const places = useMemo(() => {
    const made: Omit<ArcadePlace, 'about' | 'memory'>[] = [];
    const by = t('arcade.createdBy', 'Created by');
    const words = { single: t('arcade.waySingle', 'Single player'), multi: t('arcade.wayMulti', 'Multiplayer'), online: t('arcade.wayOnline', 'Online') };
    const waysOf = (id: string) => WAYS.filter((way) => factsOf(id).ways.includes(way)).map((way): WayWords => [way, words[way]]);
    const costOf = (slug: string) => {
      const known = listings.data?.prices;
      if (PRICED.includes(slug) && !known) return undefined;
      const rule = known?.[slug];
      if (!rule?.price) return t('arcade.priceFree', 'Free');
      const tokens = rule.price === 1 ? t('arcade.priceOneToken', '1 token') : t('arcade.priceTokens', { defaultValue: '{{amount}} tokens', amount: rule.price.toLocaleString() });
      return rule.mode === 'daily' && rule.free ? t('arcade.priceAfterFree', { defaultValue: '{{free}} free a day, then {{tokens}}', free: formatCount(rule.free), tokens }) : tokens;
    };
    const priced = (slug: string) => {
      const cost = costOf(slug);
      return { cost, price: cost && t('arcade.price', { defaultValue: 'Price: {{price}}', price: cost }) };
    };
    for (const group of GROUPS) {
      const username = group.username ?? (group.id === 'riftn' ? 'riftn' : undefined);
      const person = username ? people.find((one) => one.username?.toLowerCase() === username) : undefined;
      const outside = group.profileUrl?.split('/').pop();
      const lock = parseBadgeLock(person?.badgeLock);
      const maker: ArcadeMaker = {
        name: person?.displayName?.trim() || (group.id === 'riftn' ? 'Riftn' : username ?? group.name ?? t('arcade.otherGames')),
        handle: username ?? outside,
        username,
        profileUrl: group.profileUrl,
        address: person?.address,
        avatar: person?.avatarImageUrl ? buildAvatarUrl(person.address, person.avatarImageUrl, 160) : outside ? `/arcade/makers/${outside.toLowerCase()}.webp` : group.avatarUrl,
        badge: person?.premium ? premiumMarkUrl(person.premium) : (person && getBadgeUrl(person.badgeBalance, username, { username, lock })) || undefined,
        badgeBalance: person?.badgeBalance,
        badgeLock: lock,
      };
      const original = group.id === 'riftn';
      for (const game of group.games) {
        if (game === SQUARE) {
          if (!kids) made.push({
            id: SQUARE.slug, title: t('square.title', 'Town Hall Square'), line: t('square.entryHint', 'A live 3D place to listen in or host.'),
            action: t('square.enter', 'Walk in'), href: '/square', art: `/arcade/town-hall-square${scene}.webp`, focus: [0.3, 0.4], end: true, original: true, maker, by, ...priced(SQUARE.slug), ways: waysOf(SQUARE.slug),
          });
        } else if (game === HQ) {
          if (!kids) made.push({
            id: HQ.slug, title: 'Riftn HQ', line: t('arcade.hqLine', 'Walk round our 3D office, see what is being built and talk to whoever is in.'),
            action: t('hq.enter', 'Enter HQ'), href: '/build?hq=1', art: '/arcade/hq-2.webp', focus: FOCUS.hq, original: true, maker, by, ...priced(HQ.slug), ways: waysOf(HQ.slug),
          });
        } else if ('soon' in game) {
          const soon = t('copy.4f7d64017689', { defaultValue: 'Coming soon' });
          made.push({
            id: game.soon, title: game.title, line: t(game.lineKey, { defaultValue: game.line }), action: soon, href: '', soon: true,
            art: game.art, focus: FOCUS[game.soon], original, maker, by, price: soon, cost: soon, ways: waysOf(game.soon),
          });
        } else if ('listingSlug' in game) {
          const external = game.href.startsWith('https://');
          if (external && kids) continue;
          const editable = Boolean(listings.data?.editable.includes(game.listingSlug)), hidden = Boolean(listings.data?.hidden.includes(game.listingSlug));
          if (listings.data && (!hidden || editable)) made.push({
            id: game.listingSlug, title: t(game.titleKey, { defaultValue: game.title }), line: t(game.blurbKey, { defaultValue: game.blurb }),
            action: t('arcade.play', 'Play'), href: game.href, external, art: game.art, maker, by, ...priced(game.listingSlug), ways: waysOf(game.listingSlug), listing: { slug: game.listingSlug, hidden, editable },
          });
        } else if ('tagline' in game) {
          made.push({
            id: game.slug, title: game.title, line: game.tagline, action: game.action, href: `/arcade/${game.slug}`, art: CLEAN_ART[game.slug] ?? game.art, focus: FOCUS[game.slug], original, maker, by, ...priced(game.slug), ways: waysOf(game.slug),
            manualHref: game.manual ? `/arcade/${game.slug}?manual=1` : undefined, onlineHref: game.onlineHref, slowHref: game.slowHref,
          });
        }
      }
    }
    return made.sort((a, b) => Number(a.end ?? false) - Number(b.end ?? false) || originalsFirst(a, b)).map((place): ArcadePlace => {
      const { ram } = factsOf(place.id);
      return { ...place, about: t(`arcade.about.${place.id}`, { defaultValue: place.line }), memory: ram ? { words: t('arcade.memory', { defaultValue: '{{amount}} GB RAM', amount: ram }), heavy: ram > HEAVY } : undefined };
    });
  }, [t, kids, listings.data, people]);

  return { places, pending: listings.isPending, failed: listings.isError && !listings.data };
}

/** Lets a maker take their game off the street, or put it back. */
export function useArcadeListing() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ slug, hidden }: { slug: string; hidden: boolean }) => setArcadeListing(slug, hidden),
    onSuccess: async ({ slug, hidden }) => {
      await queryClient.cancelQueries({ queryKey: LISTINGS });
      queryClient.setQueriesData<ArcadeListingState>({ queryKey: LISTINGS }, (current) => current && ({
        ...current,
        hidden: hidden ? [...new Set([...current.hidden, slug])] : current.hidden.filter((id) => id !== slug),
      }));
      await queryClient.invalidateQueries({ queryKey: LISTINGS });
    },
    onError: () => toast.error(t('arcade.listingUpdateError')),
  });
}
