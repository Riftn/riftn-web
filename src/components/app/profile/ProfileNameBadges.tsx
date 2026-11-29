/**
 * Colourful badges beside a profile name (Requests 9659bb18)
 * ==========================================================
 * - The creator/business category ("Video creator", "Shop") used to be a
 *   grey line of text under the name. It is now a glossy badge in the
 *   category's own colour, right beside the name; tapping it (or hovering on
 *   a computer) slides its name out.
 * - When the Badge Museum is switched on, the three rarest earned milestone
 *   medals sit beside the name too, in their own colours. Tapping them opens
 *   the museum.
 *
 * Same in the app (components/Profile/ProfileNameBadges.tsx).
 *
 * @module components/app/profile/ProfileNameBadges
 */

import { useId, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Award,
  BookOpen,
  Briefcase,
  Cake,
  Camera,
  Clapperboard,
  Cpu,
  Gamepad2,
  HeartHandshake,
  Landmark,
  Lightbulb,
  Megaphone,
  Mic,
  Music,
  Newspaper,
  Palette,
  PenLine,
  Radio,
  Rocket,
  ShoppingBag,
  Smartphone,
  Smile,
  Star,
  Store,
  Tag,
  Trophy,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { readAccountCategory, readAccountType } from '@/lib/account-type';
import { categoryColour, faceStops, glyphOn, rgbVars } from '@/lib/badge-colours';
import { earnedByRarity, useMilestones } from '@/hooks/use-milestones';
import { BadgeMuseumSheet, Medal } from '@/components/app/profile/BadgeMuseum';
import { cn } from '@/lib/utils';
import '@/styles/badge-museum.css';

/** One glyph per category; the same names as the app's icon set. */
const CATEGORY_ICONS: Record<string, LucideIcon> = {
  artist: Palette,
  musician: Music,
  gamer: Gamepad2,
  streamer: Radio,
  writer: PenLine,
  podcaster: Mic,
  educator: Lightbulb,
  athlete: Trophy,
  photographer: Camera,
  video_creator: Clapperboard,
  comedian: Smile,
  developer: Cpu,
  public_figure: Star,
  brand: Tag,
  shop: ShoppingBag,
  restaurant: Store,
  cafe: Cake,
  agency: Megaphone,
  community: Users,
  media: Newspaper,
  app: Smartphone,
  project: Rocket,
  nonprofit: HeartHandshake,
  local_business: Landmark,
  creator: Star,
  business: Briefcase,
  other: Award,
};

/** Which badge an account wears: its category, or its type when none is picked. */
export function categoryBadgeFor(customs: Record<string, unknown> | null | undefined): { id: string; labelKey: string } | null {
  const type = readAccountType(customs);
  if (type === 'personal') return null;
  const category = readAccountCategory(customs);
  if (category) return { id: category === 'other' ? (type === 'business' ? 'business' : 'other') : category, labelKey: `accountType.cat.${category}` };
  return { id: type, labelKey: `accountType.type.${type}` };
}

const DISC = 22;

/** The category badge: a glossy disc; its name slides out on tap or hover. */
export function CategoryBadge({ customs, className }: { customs: Record<string, unknown> | null | undefined; className?: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const badge = categoryBadgeFor(customs);
  if (!badge) return null;

  const colour = categoryColour(badge.id);
  const [hi, mid, lo] = faceStops(colour);
  const Icon = CATEGORY_ICONS[badge.id] ?? Award;
  const label = t(badge.labelKey);
  const c = DISC / 2;

  return (
    <button
      type="button"
      data-category-badge={badge.id}
      aria-label={label}
      aria-expanded={open}
      title={label}
      onClick={() => setOpen((v) => !v)}
      className={cn(
        'inline-flex h-8 flex-none items-center rounded-lg text-[13px] font-semibold leading-none',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/60',
        className,
      )}
      style={{ '--bm-c': rgbVars(colour), '--bm-glyph': glyphOn(colour) } as CSSProperties}
    >
      <span aria-hidden className="bm-medal" data-earned style={{ width: DISC, height: DISC }}>
        <span className="bm-glow" />
        <svg className="bm-face" width={DISC} height={DISC} viewBox={`0 0 ${DISC} ${DISC}`}>
          <defs>
            <radialGradient id={`${uid}f`} cx="35%" cy="28%" r="80%">
              <stop offset="0" stopColor={hi} />
              <stop offset="0.48" stopColor={mid} />
              <stop offset="1" stopColor={lo} />
            </radialGradient>
            <linearGradient id={`${uid}s`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity="0.4" />
              <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <circle cx={c} cy={c} r={c} fill={`url(#${uid}f)`} />
          <circle cx={c} cy={c} r={c} fill={`url(#${uid}s)`} />
          <circle cx={c} cy={c} r={c - 1} fill="none" stroke="#fff" strokeOpacity={0.45} strokeWidth={1} />
        </svg>
        <Icon className="bm-medal-icon" style={{ width: 12, height: 12 }} strokeWidth={2.25} />
      </span>
      <span className="bm-cat-label">{label}</span>
    </button>
  );
}

/**
 * The three rarest earned milestone medals beside the name, only while the
 * Badge Museum is switched on. Tapping them opens the museum.
 */
export function NameMilestoneMedals({ address, className }: { address?: string | null; className?: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { data } = useMilestones(address);
  if (!data || data.hidden) return null;
  const top = earnedByRarity(data.milestones).slice(0, 3);
  if (!top.length) return null;

  return (
    <>
      <button
        type="button"
        data-name-medals
        aria-label={t('badgeMuseum.open', 'Open Badge Museum')}
        onClick={() => setOpen(true)}
        className={cn(
          'inline-flex h-8 flex-none items-center gap-1 rounded-lg px-0.5',
          'focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/60',
          className,
        )}
      >
        {top.map((m) => (
          <Medal key={m.id} m={m} size={DISC} />
        ))}
      </button>
      <BadgeMuseumSheet address={address} open={open} onOpenChange={setOpen} />
    </>
  );
}
