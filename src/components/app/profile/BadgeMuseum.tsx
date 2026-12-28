/**
 * Badge Museum
 * ============
 * Milestone badges (Requests c8a73e8c): first 1K views, 50 videos uploaded,
 * 1K followers and so on. The server works out which steps are earned from
 * stats it already keeps; this draws them as a medal wall.
 *
 * The museum is off by default and lives in Settings (`BadgeMuseumSetting`).
 * Only someone who switches "Show my Badge Museum" on gets it on
 * their profile; while it is off the profile shows nothing museum-related to
 * anyone, the owner included (`customs.badgeMuseumVisibility`, server-side).
 *
 * - `BadgeMuseumPanel` sits under the follower counts: the three rarest
 *   earned medals on a small podium, and a "See all" that opens the museum.
 * - `BadgeMuseumSheet` is the museum: the podium, then every other badge as
 *   a medal. Locked ones are engraved outlines with a progress ring.
 *
 * Every badge has its own colour (lib/badge-colours, Requests 9659bb18):
 * earned ones are glossy rosettes with a soft glow, locked ones an outline
 * with a progress ring and bar in that colour. Every glyph is from the icon
 * set: no emoji.
 *
 * @module components/app/profile/BadgeMuseum
 */

import { lazy, Suspense, useId, useRef, useState, type CSSProperties } from 'react';
import {
  Award,
  ChevronRight,
  Clapperboard,
  Crown,
  Eye,
  EyeOff,
  Film,
  Heart,
  Landmark,
  Mic,
  Radio,
  Rocket,
  Star,
  TrendingUp,
  Trophy,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NameBadgePicker } from '@/components/premium/NameBadgePicker';
import type { TFunction } from 'i18next';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { earnedByRarity, useMilestones, type Milestone, type Trophy as MilestoneTrophy } from '@/hooks/use-milestones';
import { formatCount } from '@/lib/format-count';
import { faceStops, glyphOn, milestoneColour, rgbVars, rosettePath } from '@/lib/badge-colours';
import { LoadFailed } from '@/components/app/LoadFailed';
import { PageTilesLoading } from '@/components/app/page-kit/PageRowsLoading';
import { cn } from '@/lib/utils';
import { FanBadgeArt } from '@/components/app/fan-badge/FanBadgeArt';
import { FanBadgeEntry } from '@/components/app/fan-badge/FanBadgeEntry';
import { useMyFanBadge } from '@/hooks/use-fan-badge';
import { useAppTheme } from '@/contexts/ThemeContext';
import { useLateArrival } from '@/hooks/use-late-arrival';
import { fanCountryName, isFanBadge, type FanBadge } from '@/lib/fan-badge';
import '@/styles/badge-museum.css';

const FanBadgeSheet = lazy(() => import('@/components/app/fan-badge/FanBadgeSheet').then((m) => ({ default: m.FanBadgeSheet })));

/** One glyph per step, so each medal reads apart from its neighbours. */
const ICONS: Record<string, LucideIcon> = {
  views_1k: Eye,
  views_10k: TrendingUp,
  views_100k: Rocket,
  views_1m: Star,
  videos_10: Clapperboard,
  videos_50: Film,
  videos_200: Trophy,
  followers_100: UserPlus,
  followers_1k: Users,
  followers_10k: Crown,
  likes_1k: Heart,
  first_live: Radio,
  live_10h: Mic,
};

const iconFor = (id: string): LucideIcon => ICONS[id] ?? Award;

/** "1M views", "50 videos", "First live". */
function milestoneName(t: TFunction, m: Pick<Milestone, 'id' | 'kind' | 'goal'>): string {
  const value = formatCount(m.goal);
  switch (m.kind) {
    case 'views':
      return t('badgeMuseum.name.views', { defaultValue: '{{value}} views', value });
    case 'videos':
      return t('badgeMuseum.name.videos', { defaultValue: '{{value}} videos', value });
    case 'followers':
      return t('badgeMuseum.name.followers', { defaultValue: '{{value}} followers', value });
    case 'likes':
      return t('badgeMuseum.name.likes', { defaultValue: '{{value}} likes', value });
    case 'lives':
      return t('badgeMuseum.name.firstLive', 'First live');
    case 'liveHours':
      return t('badgeMuseum.name.liveHours', { defaultValue: '{{value}} hours live', value });
    default:
      return m.id;
  }
}

function milestoneHint(t: TFunction, m: Milestone): string {
  switch (m.kind) {
    case 'views':
      return t('badgeMuseum.hint.views', 'Views across all posts');
    case 'videos':
      return t('badgeMuseum.hint.videos', 'Videos uploaded');
    case 'followers':
      return t('badgeMuseum.hint.followers', 'Followers');
    case 'likes':
      return t('badgeMuseum.hint.likes', 'Likes received');
    case 'lives':
      return t('badgeMuseum.hint.firstLive', 'Go live once');
    case 'liveHours':
      return t('badgeMuseum.hint.liveHours', 'Hours streamed live');
    default:
      return '';
  }
}

const progressPct = (m: Milestone) => Math.max(0, Math.min(100, Math.round((m.value / m.goal) * 100)));

interface MedalProps {
  m: Milestone;
  size: number;
  /** Locked medals draw how far along they are as a ring. */
  ring?: boolean;
  /** Stagger slot for the entrance. */
  index?: number;
  /** The glow behind an earned medal breathes (the museum's podium). */
  breathe?: boolean;
  className?: string;
}

/**
 * A medal in the badge's own colour. Earned: a glossy rosette with a soft
 * glow. Locked: an outline with a progress ring in that colour.
 */
export function Medal({ m, size, ring, index, breathe, className }: MedalProps) {
  const Icon = iconFor(m.id);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const colour = milestoneColour(m.id);
  const r = size / 2 - 1.5;
  const c = 2 * Math.PI * r;
  const pct = progressPct(m);
  const [hi, mid, lo] = faceStops(colour);
  const face = rosettePath(size);
  return (
    <span
      aria-hidden
      data-medal={m.id}
      data-earned={m.earned || undefined}
      className={cn('bm-medal', index !== undefined && 'bm-rise', className)}
      style={{
        width: size,
        height: size,
        '--bm-i': index ?? 0,
        '--bm-arc': c,
        '--bm-arc-to': c * (1 - pct / 100),
        '--bm-c': rgbVars(colour),
        '--bm-glyph': glyphOn(colour),
      } as CSSProperties}
    >
      {m.earned ? (
        <>
          <span className="bm-glow" data-breathe={breathe || undefined} />
          <svg className="bm-face" width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
            <defs>
              <radialGradient id={`${uid}f`} cx="35%" cy="28%" r="80%">
                <stop offset="0" stopColor={hi} />
                <stop offset="0.48" stopColor={mid} />
                <stop offset="1" stopColor={lo} />
              </radialGradient>
              <linearGradient id={`${uid}s`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#fff" stopOpacity="0.38" />
                <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={face} fill={`url(#${uid}f)`} />
            <path d={face} fill={`url(#${uid}s)`} />
            <circle cx={size / 2} cy={size / 2} r={size * 0.35} fill="none" stroke="#fff" strokeOpacity={0.5} strokeWidth={1.25} />
          </svg>
        </>
      ) : (
        ring && (
          <svg className="bm-ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
            <circle className="bm-ring-track" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={2.5} />
            {pct > 0 && (
              <circle
                className="bm-ring-arc"
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeDasharray={c}
                strokeDashoffset={c * (1 - pct / 100)}
              />
            )}
          </svg>
        )
      )}
      <Icon className="bm-medal-icon" style={{ width: Math.round(size * 0.42), height: Math.round(size * 0.42) }} strokeWidth={2} />
    </span>
  );
}

/**
 * The three rarest earned medals, the rarest raised in the middle on the
 * tallest plinth. Fewer than three earned: the ones there are, still centred.
 */
export function MedalPodium({
  medals,
  sizes,
  labels,
  t,
  stagger,
  breathe,
}: {
  medals: Milestone[];
  sizes: [number, number];
  labels?: boolean;
  t?: TFunction;
  stagger?: boolean;
  /** The medals' glow breathes (the museum sheet). */
  breathe?: boolean;
}) {
  const [first, second, third] = medals;
  const slots = [second, first, third].filter((m): m is Milestone => !!m);
  const plinth = labels ? [16, 28, 10] : [5, 10, 3];
  return (
    <div data-medal-podium className={cn('flex items-end justify-center', labels ? 'gap-3.5' : 'gap-1.5')}>
      {slots.map((m) => {
        const place = m === first ? 1 : m === second ? 0 : 2;
        const size = place === 1 ? sizes[1] : sizes[0];
        return (
          <div key={m.id} className={cn('flex flex-col items-center', labels ? 'gap-2' : 'gap-1')}>
            <Medal m={m} size={size} index={stagger ? place : undefined} breathe={breathe} />
            {labels && t && (
              <span className="max-w-[96px] text-center text-xs font-semibold leading-tight text-white">{milestoneName(t, m)}</span>
            )}
            <span
              aria-hidden
              className="bm-plinth"
              style={{ width: size + (labels ? 16 : 6), height: plinth[place], borderRadius: labels ? '6px 6px 0 0' : '2px 2px 0 0' }}
            />
          </div>
        );
      })}
    </div>
  );
}

interface BadgeMuseumPanelProps {
  /** Wallet of the person whose profile is on screen. */
  address?: string | null;
  className?: string;
}

/**
 * Under the follower counts, only when the owner has switched the museum on
 * and earned something: the podium and a way into the full museum.
 */
export function BadgeMuseumPanel({ address, className }: BadgeMuseumPanelProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { data } = useMilestones(address);
  const fanBadge = useShownFanBadge(address, data?.fanBadge);
  const colourful = useAppTheme().themeChoice === 'colourful';

  const earned = earnedByRarity(data?.milestones ?? []);
  const trophies = data?.trophies ?? [];
  const shown = !!data && !data.hidden && (earned.length > 0 || !!fanBadge || trophies.length > 0);
  const panelRef = useRef<HTMLElement>(null);
  useLateArrival(panelRef, shown);

  if (!shown) return null;
  const count = earned.length + trophies.length;

  const title = t('badgeMuseum.title', 'Badge Museum');

  // Colourful (Requests 58430b4a): one glowing card, the title on the left
  // and the first four earned badges on the right.
  if (colourful) {
    return (
      <section ref={panelRef} data-badge-museum-panel data-cf-museum aria-label={title} className={cn('mt-4', className)}>
        <button
          type="button"
          data-badge-museum-open
          onClick={() => setOpen(true)}
          aria-label={t('badgeMuseum.open', 'Open Badge Museum')}
          className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition-transform duration-150 active:scale-[0.99]"
        >
          <span data-cf-museum-crown aria-hidden className="grid size-10 flex-none place-items-center rounded-xl">
            <Crown className="size-5 text-white" strokeWidth={2.2} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-semibold leading-5 text-white">{title}</span>
            <span data-cf-museum-count className="mt-0.5 block truncate text-xs">
              {t('badgeMuseum.earnedCount', { defaultValue: '{{value}} earned', value: formatCount(count) })}
            </span>
          </span>
          <span data-cf-museum-medals className="flex flex-none items-center gap-1">
            {trophies.slice(0, 2).map((tr) => <TrophyArt key={tr.id} trophy={tr} size={26} />)}
            {fanBadge && <FanBadgeArt badge={fanBadge} size={26} className="flex-none" />}
            {earned.slice(0, Math.max(0, 4 - Math.min(2, trophies.length) - (fanBadge ? 1 : 0))).map((m, index) => (
              <Medal key={m.id} m={m} size={26} index={index} />
            ))}
          </span>
          <ChevronRight aria-hidden className="size-4 flex-none text-white/70" />
        </button>
        <BadgeMuseumSheet address={address} open={open} onOpenChange={setOpen} />
      </section>
    );
  }

  return (
    <section ref={panelRef} data-badge-museum-panel aria-label={title} className={cn('mt-4', className)}>
      <button
        type="button"
        data-badge-museum-open
        onClick={() => setOpen(true)}
        aria-label={t('badgeMuseum.open', 'Open Badge Museum')}
        className={cn(
          'bm-panel flex w-full items-end gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-3 pb-2.5 pt-3 text-left',
          'transition-colors duration-200 hover:bg-white/[0.07] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/60',
        )}
      >
        {trophies.slice(0, 2).map((tr) => <TrophyArt key={tr.id} trophy={tr} size={50} className="self-center" />)}
        {fanBadge && <FanBadgeArt badge={fanBadge} size={50} className="flex-none self-center" />}
        {earned.length > 0 && <MedalPodium medals={earned.slice(0, trophies.length ? 1 : 3)} sizes={[40, 50]} stagger />}
        <span className="ml-auto min-w-0 pb-1 text-right">
          <span className="block text-sm font-semibold text-white">{title}</span>
          <span className="mt-0.5 block text-xs text-white/50">
            {t('badgeMuseum.earnedCount', { defaultValue: '{{value}} earned', value: formatCount(count) })}
            {' · '}
            {t('badgeMuseum.seeAll', 'See all')}
          </span>
        </span>
      </button>
      <BadgeMuseumSheet address={address} open={open} onOpenChange={setOpen} />
    </section>
  );
}

interface BadgeMuseumSheetProps {
  address?: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function BadgeMuseumSheet({ address, open, onOpenChange }: BadgeMuseumSheetProps) {
  const { t, i18n } = useTranslation();
  const { data, isLoadingError, refetch } = useMilestones(open ? address : null);
  const { address: me } = useMyFanBadge();
  const isOwner = !!me && !!address && me === address.toLowerCase();
  const fanBadge = useShownFanBadge(address, data?.fanBadge);
  // Picking a fan badge swaps the museum for the picker and back again.
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState(false);

  const earned = earnedByRarity(data?.milestones ?? []);
  const podium = earned.slice(0, 3);
  // The rest of the wall: earned ones (rarest first), then locked ones closest to done.
  const wall = [
    ...earned.slice(3),
    ...(data?.milestones ?? [])
      .filter((m) => !m.earned)
      .sort((a, b) => b.value / b.goal - a.value / a.goal || a.rarity - b.rarity),
  ];

  return (
    <>
    <Drawer open={open && !picking} onOpenChange={onOpenChange}>
      <DrawerContent column glass className="max-h-[88dvh]" data-badge-museum>
        <DrawerHeader className="px-4 pb-1 text-left">
          <DrawerTitle className="flex items-center gap-2 text-white">
            <Landmark aria-hidden className="h-5 w-5" />
            {t('badgeMuseum.title', 'Badge Museum')}
          </DrawerTitle>
          <DrawerDescription className="text-xs text-white/50">
            {!!data?.total && t('badgeMuseum.summary', {
              defaultValue: '{{earned}} of {{total}} badges earned',
              earned: formatCount(data.earned),
              total: formatCount(data.total),
            })}
            {data?.hidden && (
              <span data-badge-museum-hidden className="ml-2 inline-flex items-center gap-1 align-middle">
                <EyeOff aria-hidden className="h-3 w-3" />
                {t('badgeMuseum.hiddenNote', 'Only you can see it')}
              </span>
            )}
          </DrawerDescription>
        </DrawerHeader>
        <div className="overflow-y-auto scrollbar-hide px-4 pb-8">
          {/* The fan badge sits first (Requests c82c50aa). The owner can pick or change it here. */}
          {isOwner ? (
            <div data-museum-fan-badge className="mx-auto mt-3 max-w-lg space-y-3"><NameBadgePicker /><FanBadgeEntry onOpen={() => { setPicked(true); setPicking(true); }} /></div>
          ) : fanBadge ? (
            <div data-museum-fan-badge className="flex flex-col items-center gap-1.5 pt-4">
              <FanBadgeArt badge={fanBadge} size={88} breathe />
              <span className="text-xs font-semibold text-white">
                {t('fanBadge.title', 'Fan badge')} · {fanCountryName(fanBadge.country, i18n.language)}
              </span>
            </div>
          ) : null}
          {!data && (isLoadingError ? <LoadFailed onRetry={refetch} size="drawer" /> : (
            <PageTilesLoading tiles={8} className="mx-auto grid max-w-2xl grid-cols-4 gap-x-1.5 gap-y-6 pt-4 sm:grid-cols-5" tile="mx-auto size-14 rounded-full" />
          ))}
          {data?.trophies?.length ? (
            <section data-museum-trophies className="pt-4">
              <h3 className="mb-2 text-center text-xs font-semibold text-white/60">{t('badgeMuseum.trophiesTitle', 'Collectibles')}</h3>
              <ul className="flex flex-wrap justify-center gap-4">
                {data.trophies.map((tr) => (
                  <li key={tr.id} data-trophy={tr.kind} className="flex w-28 flex-col items-center gap-1.5 text-center">
                    {tr.txUrl ? (
                      <a href={tr.txUrl} target="_blank" rel="noopener noreferrer" aria-label={tr.name}>
                        <TrophyArt trophy={tr} size={96} />
                      </a>
                    ) : (
                      <TrophyArt trophy={tr} size={96} />
                    )}
                    <span className="text-xs font-semibold leading-tight text-white">{tr.name}</span>
                    {tr.status === 'pending' && <span className="text-[11px] text-white/50">{t('badgeMuseum.trophyPending', 'On its way')}</span>}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {podium.length > 0 && (
            <div className="pb-1 pt-4">
              <MedalPodium medals={podium} sizes={[64, 80]} labels t={t} stagger breathe />
            </div>
          )}
          {wall.length > 0 && (
            <ul
              className={cn(
                'mx-auto grid max-w-2xl grid-cols-4 gap-x-1.5 gap-y-4 sm:grid-cols-5',
                podium.length > 0 && 'border-t border-white/10 pt-4',
              )}
            >
              {wall.map((m, i) => (
                <WallMedal key={m.id} m={m} t={t} index={i + 3} />
              ))}
            </ul>
          )}
          {data && <p className="mt-5 text-center text-[11px] text-white/40">{t('badgeMuseum.footer', 'Badges unlock on their own as milestones are reached.')}</p>}
        </div>
      </DrawerContent>
    </Drawer>
    {picked && (
      <Suspense fallback={null}>
        <FanBadgeSheet open={open && picking} onOpenChange={setPicking} />
      </Suspense>
    )}
    </>
  );
}

/**
 * The fan badge a profile shows. On your own profile it follows what you just
 * saved (the museum's answer is cached a few minutes); others see the server's.
 */
function useShownFanBadge(address: string | null | undefined, fromServer: FanBadge | null | undefined): FanBadge | null {
  const { address: me, state } = useMyFanBadge();
  if (me && address && me === address.toLowerCase() && state) return state.staker ? state.badge : null;
  return isFanBadge(fromServer) ? fromServer : null;
}

/** An event NFT's picture, square with soft corners like the NFT itself. */
function TrophyArt({ trophy, size, className }: { trophy: MilestoneTrophy; size: number; className?: string }) {
  return (
    <img
      src={trophy.image}
      alt={trophy.name}
      title={trophy.name}
      loading="lazy"
      width={size}
      height={size}
      className={cn('flex-none object-cover', className)}
      style={{ width: size, height: size, borderRadius: Math.max(6, Math.round(size / 8)) }}
    />
  );
}

function WallMedal({ m, t, index }: { m: Milestone; t: TFunction; index: number }) {
  const name = milestoneName(t, m);
  return (
    <li
      data-milestone={m.id}
      data-earned={m.earned || undefined}
      title={milestoneHint(t, m)}
      className="flex flex-col items-center gap-1.5 text-center"
      style={{ '--bm-c': rgbVars(milestoneColour(m.id)) } as CSSProperties}
    >
      <Medal m={m} size={54} ring index={index} />
      <span className={cn('text-xs font-semibold leading-tight break-words', m.earned ? 'text-white' : 'text-white/60')}>{name}</span>
      {!m.earned && (
        <>
          {/* How far along, as a bar in the badge's colour. */}
          <span aria-hidden className="bm-bar">
            <span className="bm-bar-fill" style={{ width: `${progressPct(m)}%` }} />
          </span>
          <span className="-mt-0.5 tabular-nums text-[11px] leading-tight text-white/70">
            {t('badgeMuseum.progress', {
              defaultValue: '{{value}} / {{goal}}',
              value: formatCount(m.value),
              goal: formatCount(m.goal),
            })}
          </span>
        </>
      )}
    </li>
  );
}
