import { RANKS, rankOf, SUITS, suitOf } from '@/lib/poker/cards';
import { cn } from '@/lib/utils';

export const SUIT_PATHS = {
  h: 'M12 21C5 15 2 11.500 2 7.800 2 4.800 4.300 3 6.700 3 9 3 11 4.300 12 6.300 13 4.300 15 3 17.300 3 19.700 3 22 4.800 22 7.800 22 11.500 19 15 12 21z',
  d: 'M12 2l8 10-8 10L4 12z',
  s: 'M12 2c4 5 9 7.500 9 11.800 0 2.700-2 4.400-4.200 4.400-1.500 0-2.800-.7-3.600-1.900.2 2.200.9 4 2.300 5.700h-7c1.400-1.700 2.100-3.500 2.300-5.700-.8 1.200-2.100 1.900-3.600 1.900C5 18.200 3 16.500 3 13.800 3 9.500 8 7 12 2z',
  c: 'M12 2a4.700 4.700 0 0 1 4.200 6.800A4.700 4.700 0 1 1 13.300 16c.2 2.200.9 4.300 2.200 6h-7c1.300-1.700 2-3.800 2.200-6A4.700 4.700 0 1 1 7.800 8.800 4.700 4.700 0 0 1 12 2z',
} as const;
const SUIT_NAMES = ['♠', '♥', '♦', '♣'];

/** One card, `width` pixels wide. `card` null or -1 draws its back. */
export function PlayingCard({ card, width, delay = 0, dim, className }: { card: number | null; width: number; delay?: number; dim?: boolean; className?: string }) {
  const box = { width, height: Math.round(width * 1.4), borderRadius: Math.max(4, Math.round(width * 0.12)), animationDelay: `${delay}ms` };
  if (card === null || card < 0) {
    return (
      <span aria-hidden className={cn('poker-card inline-flex shrink-0 items-center justify-center border-2 border-[#e9e9ec] bg-[#17171c]', className)} style={box}>
        <svg viewBox="0 0 24 24" style={{ width: '50%' }} fill="#e9e9ec"><path d={SUIT_PATHS.s} /></svg>
      </span>
    );
  }
  const suit = SUITS[suitOf(card)], rank = RANKS[rankOf(card)], colour = suit === 'h' || suit === 'd' ? '#c9302c' : '#15151a';
  return (
    <span role="img" aria-label={`${rank} ${SUIT_NAMES[suitOf(card)]}`} data-own-ink
      className={cn('poker-card relative inline-block shrink-0 bg-[#fbfbf8] shadow-[0_3px_10px_rgba(0,0,0,0.5)] transition-opacity', dim && 'opacity-50', className)} style={box}>
      <span className="absolute font-extrabold leading-none" style={{ left: '9%', top: '5%', fontSize: width * 0.42, letterSpacing: '-0.04em', color: colour }}>{rank}</span>
      <svg viewBox="0 0 24 24" className="absolute" style={{ right: '8%', bottom: '7%', width: '56%' }} fill={colour}><path d={SUIT_PATHS[suit]} /></svg>
    </span>
  );
}
