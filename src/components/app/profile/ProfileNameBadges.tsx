/**
 * Colourful badges beside a profile name (Requests 9659bb18)
 * ==========================================================
 * - The creator/business category ("Video creator", "Shop") used to be a
 *   grey line of text under the name. It is now a glossy badge in the
 *   category's own colour, right beside the name; tapping it (or hovering on
 *   a computer) slides its name out.
 * - Milestone medals stay in the Badge Museum: the poster asked for the
 *   name to keep just one special badge (EarlySupporterChip) beside it.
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
import { PROFILE_BADGE_SIZE as DISC } from '@/lib/badge-poster-bounds';
import { categoryColour, faceStops, glyphOn, rgbVars } from '@/lib/badge-colours';
import { readCategoryAsWord } from '@/lib/badge-order';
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

/**
 * The category badge: a glossy disc; its name slides out on tap or hover.
 * When the owner switched it to a word (Requests 4de45632), just the small
 * grey word. `as` forces one look (the Arrange badges editor shows both).
 */
export function CategoryBadge({ customs, className, as }: { customs: Record<string, unknown> | null | undefined; className?: string; as?: 'badge' | 'word' }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const badge = categoryBadgeFor(customs);
  if (!badge) return null;

  if ((as ?? (readCategoryAsWord(customs) ? 'word' : 'badge')) === 'word') {
    return (
      <span data-category-word={badge.id} className={cn('inline-flex h-8 flex-none items-center whitespace-nowrap text-[15px] font-medium leading-none text-zinc-500', className)}>
        {t(badge.labelKey)}
      </span>
    );
  }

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
