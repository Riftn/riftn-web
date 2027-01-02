/**
 * Live stream gift tiers
 * ======================
 * The ladder a gift amount lands on, and the celebration it buys.
 *
 * This is the web half of a contract the mobile app already shipped: its
 * GiftModal writes the tier's NAME into the gift record as `selectedTier`, and
 * its viewer reads that name back off the `streamer.tip` socket broadcast to
 * decide what to play. Web sent no tier at all, so a gift from a browser
 * played the bottom tier on every phone watching — and browsers played
 * nothing, because web had no picker and no overlay.
 *
 * So the names below are not free text. They are the strings mobile matches
 * on, and changing one silently downgrades every cross-platform gift to a
 * Love Heart. Display names go through i18n; `name` stays English on the wire.
 */

/** The small gifts, 100 to 900: an icon that flies up from the heart button instead of a show on the screen. */
export type SmallGiftKey = 'rose' | 'wave' | 'star' | 'maple' | 'earth' | 'planet' | 'clover' | 'posy' | 'rocket';

export type GiftTierKey =
  | 'applesauce'
  | 'heart'
  | 'applause'
  | 'chocolate'
  | 'bouquet'
  | 'crown'
  | 'magicRing'
  | 'spartans'
  | 'party'
  | 'moon'
  | 'iceOut'
  | 'nice'
  | 'smokeOut'
  | 'supercar'
  | 'champagne'
  | 'gold10'
  | 'ultimate'
  | SmallGiftKey;

export interface GiftTier {
  key: GiftTierKey;
  /** Lowest DHB amount that buys this tier. */
  min: number;
  /** The wire name. Matched by mobile — do not translate this one. */
  name: string;
  /** i18n key for the label a viewer reads. */
  labelKey: string;
  /** i18n key for the one-line description under the picker. */
  descKey: string;
  descFallback: string;
  /** The character that floats up the bottom-right corner. */
  emoji: string;
  /** How long the celebration holds the screen. */
  durationMs: number;
  /**
   * Reserved Tailwind text colour for a tier mark. The picker uses emoji.
   */
  accent: string;
  /** One icon that climbs from the heart button. Never takes the screen, never waits for another gift. */
  small?: boolean;
}

/** A small gift. `durationMs` matches SMALL_SECONDS in /public/gift-show/small.js. */
const small = (key: SmallGiftKey, min: number, name: string, emoji: string, durationMs = 3780): GiftTier => ({
  key,
  min,
  name,
  labelKey: `liveGift.tier.${key}`,
  descKey: 'liveGift.tierDesc.small',
  descFallback: 'Flies up from the heart button.',
  emoji,
  durationMs,
  accent: 'text-zinc-400',
  small: true,
});

/** Richest first, so `tierFromAmount` can take the first match. */
export const GIFT_TIERS: readonly GiftTier[] = [
  {
    key: 'ultimate',
    min: 1_000_000,
    name: 'Ultimate Celebration',
    labelKey: 'liveGift.tier.ultimate',
    descKey: 'liveGift.tierDesc.ultimate',
    descFallback: 'Every celebration at once: gold, confetti, coins and a trophy.',
    emoji: '🏆',
    durationMs: 12000,
    accent: 'text-white',
  },
  {
    key: 'gold10',
    min: 750_000,
    name: 'Golden Screen',
    labelKey: 'liveGift.tier.gold10',
    descKey: 'liveGift.tierDesc.gold10',
    descFallback: 'The screen turns gold and coins rain down.',
    emoji: '🪙',
    durationMs: 10000,
    accent: 'text-zinc-100',
  },
  {
    key: 'nice',
    min: 690_000,
    name: 'Nice',
    labelKey: 'liveGift.tier.nice',
    descKey: 'liveGift.tierDesc.nice',
    descFallback: 'A neon NICE sign lights up and kisses land all over the screen.',
    emoji: '💋',
    durationMs: 8000,
    accent: 'text-pink-200',
  },
  {
    key: 'iceOut',
    min: 600_000,
    name: 'Ice Out',
    labelKey: 'liveGift.tier.iceOut',
    descKey: 'liveGift.tierDesc.iceOut',
    descFallback: 'The screen freezes over and diamonds are thrown at it.',
    emoji: '💎',
    durationMs: 8000,
    accent: 'text-sky-200',
  },
  {
    key: 'moon',
    min: 500_000,
    name: 'To the Moon',
    labelKey: 'liveGift.tier.moon',
    descKey: 'liveGift.tierDesc.moon',
    descFallback: 'A rocket lifts off, flies through the stars and lands on the moon.',
    emoji: '🚀',
    durationMs: 8500,
    accent: 'text-zinc-200',
  },
  {
    key: 'smokeOut',
    min: 420_000,
    name: 'Smoke Out',
    labelKey: 'liveGift.tier.smokeOut',
    descKey: 'liveGift.tierDesc.smokeOut',
    descFallback: 'Green smoke rolls in, lasers cut through it and snacks rain down.',
    emoji: '💨',
    durationMs: 8000,
    accent: 'text-emerald-200',
  },
  {
    key: 'party',
    min: 300_000,
    name: 'Party Celebration',
    labelKey: 'liveGift.tier.party',
    descKey: 'liveGift.tierDesc.party',
    descFallback: 'Confetti flies and a disco ball drops in.',
    emoji: '🎉',
    durationMs: 5000,
    accent: 'text-zinc-200',
  },
  {
    key: 'supercar',
    min: 250_000,
    name: 'Supercar',
    labelKey: 'liveGift.tier.supercar',
    descKey: 'liveGift.tierDesc.supercar',
    descFallback: 'A supercar drifts in, floods the screen with its lights and launches off.',
    emoji: '🏎️',
    durationMs: 7000,
    accent: 'text-red-200',
  },
  {
    key: 'spartans',
    min: 200_000,
    name: 'Spartans Army',
    labelKey: 'liveGift.tier.spartans',
    descKey: 'liveGift.tierDesc.spartans',
    descFallback: 'A shield wall marches across the stream.',
    emoji: '🛡️',
    durationMs: 4500,
    accent: 'text-zinc-300',
  },
  {
    key: 'magicRing',
    min: 100_000,
    name: 'Magic Ring',
    labelKey: 'liveGift.tier.magicRing',
    descKey: 'liveGift.tierDesc.magicRing',
    descFallback: 'A ring lands in the middle and rings out in sparkles.',
    emoji: '💍',
    durationMs: 3500,
    accent: 'text-zinc-300',
  },
  {
    key: 'champagne',
    min: 75_000,
    name: 'Champagne',
    labelKey: 'liveGift.tier.champagne',
    descKey: 'liveGift.tierDesc.champagne',
    descFallback: 'The cork flies at the screen, foam sprays and two glasses clink.',
    emoji: '🍾',
    durationMs: 6500,
    accent: 'text-amber-100',
  },
  {
    key: 'crown',
    min: 50_000,
    name: 'Crown',
    labelKey: 'liveGift.tier.crown',
    descKey: 'liveGift.tierDesc.crown',
    descFallback: 'A crown rises over the stream and glints.',
    emoji: '👑',
    durationMs: 3200,
    accent: 'text-zinc-300',
  },
  {
    key: 'bouquet',
    min: 25_000,
    name: 'Bouquet of Flowers',
    labelKey: 'liveGift.tier.bouquet',
    descKey: 'liveGift.tierDesc.bouquet',
    descFallback: 'A bouquet bursts open across the corner.',
    emoji: '💐',
    durationMs: 3000,
    accent: 'text-zinc-400',
  },
  {
    key: 'chocolate',
    min: 10_000,
    name: 'Box of Chocolate',
    labelKey: 'liveGift.tier.chocolate',
    descKey: 'liveGift.tierDesc.chocolate',
    descFallback: 'A box of chocolates tumbles up the screen.',
    emoji: '🍫',
    durationMs: 2800,
    accent: 'text-zinc-400',
  },
  {
    key: 'applause',
    min: 2_000,
    name: 'Applause',
    labelKey: 'liveGift.tier.applause',
    descKey: 'liveGift.tierDesc.applause',
    descFallback: 'A crowd puts its hands up along the bottom and claps.',
    emoji: '👏',
    durationMs: 3780,
    accent: 'text-zinc-400',
  },
  {
    key: 'applesauce',
    min: 1_500,
    name: 'AppleSauce',
    labelKey: 'liveGift.tier.applesauce',
    descKey: 'liveGift.tierDesc.applesauce',
    descFallback: 'A jar of applesauce lands in a shower of gold.',
    emoji: '🍎',
    durationMs: 3600,
    accent: 'text-zinc-400',
  },
  {
    key: 'heart',
    min: 1_000,
    name: 'Love Heart',
    labelKey: 'liveGift.tier.heart',
    descKey: 'liveGift.tierDesc.heart',
    descFallback: 'Hearts drift up the corner of the stream.',
    emoji: '❤️',
    durationMs: 2400,
    accent: 'text-zinc-400',
  },
  small('rocket', 900, 'Rockets', '🚀', 2800),
  // Was a small bouquet until the 25,000 one made two of them; the key stays so sent gifts still match.
  small('posy', 800, 'Butterfly', '🦋'),
  small('clover', 700, 'Clovers', '🍀'),
  small('planet', 600, 'Planets', '🪐'),
  small('earth', 500, 'Earth', '🌍'),
  small('maple', 400, 'Maple Leaves', '🍁'),
  small('star', 300, 'Stars', '⭐'),
  small('wave', 200, 'Waves', '🌊'),
  small('rose', 100, 'Roses', '🌹'),
] as const;

/** The floor: any gift at all plays something, even one below the ladder. */
export const BASE_GIFT_TIER = GIFT_TIERS[GIFT_TIERS.length - 1];

export function tierFromAmount(amount: number): GiftTier {
  const amt = Number(amount) || 0;
  return GIFT_TIERS.find((t) => t.key !== 'applesauce' && amt >= t.min) ?? BASE_GIFT_TIER;
}

/** Only a deliberate pick changes the gift on a 1,500-token tip. */
export function pickedTier(amount: number, apple: boolean): GiftTier {
  return apple && amount === 1_500 ? tierFromGift({ selectedTier: 'AppleSauce' }) : tierFromAmount(amount);
}

/** Names a gift was sold under before, which older records and apps not yet updated still send. */
const EARLIER_NAMES: Record<string, string> = {
  'Golden Screen (10s)': 'Golden Screen',
  Bouquet: 'Butterfly',
};

/**
 * Resolve what a gift record says it bought.
 *
 * The name wins when it is one we know, because it is what the sender picked
 * and paid for. The amount is the fallback — mobile's older records, and every
 * gift web has ever sent, carry no tier at all.
 */
export function tierFromGift(gift: { amount?: number | string; selectedTier?: string }): GiftTier {
  const name = gift.selectedTier ? (EARLIER_NAMES[gift.selectedTier] ?? gift.selectedTier) : undefined;
  const named = name ? GIFT_TIERS.find((t) => t.name === name) : undefined;
  return named ?? tierFromAmount(Number(gift.amount) || 0);
}
