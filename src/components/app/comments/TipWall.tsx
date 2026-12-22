/**
 * The coin rail: everyone who tipped this post, as one slim row of chips above
 * the comments, biggest tip first. Tips sent with a message open that comment;
 * tips sent without one show the tipper's name and amount. Each chip is the tipper's
 * face, the coin and amount, and the start of their message. Tapping a
 * chip opens that comment (and its replies) at the top of the list; tapping it
 * again closes it.
 *
 * A chip that just arrived from this viewer's own tip drops in at its rank and
 * lights up with the soft glow, the same landing every new comment gets.
 */
import { memo } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import dehubCoin from '@/assets/dehub-coin.png';
import { useTranslation } from 'react-i18next';
import i18n from '@/i18n';
import type { Comment } from '@/lib/comment-mapper';
import { formatCount } from '@/lib/feed-utils';
import { cn } from '@/lib/utils';
import '@/styles/tip-wall.css';

/** DHB is the platform's own token, so people read it as "tokens". */
function unitFor(symbol: string | undefined): string {
  if (!symbol || symbol.toUpperCase() === 'DHB') return i18n.t('tip.tokensUnit', 'tokens');
  return symbol;
}

function amountText(amount: number): string {
  return amount >= 100000
    ? formatCount(amount)
    : amount.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

/** "5,000 tokens" / "12.5 USDC"; six figures and up shorten like every other count. */
export function tipAmountLabel(tip: { amount: number; symbol: string }): string {
  return `${Number(tip.amount).toLocaleString(undefined, { maximumFractionDigits: 20 })} ${unitFor(tip.symbol)}`;
}

/** "25K" / "250" / "5 USDC": the rail's tag, where space is tight. */
function shortAmount(tip: { amount: number; symbol: string }): string {
  const n = Number(tip.amount);
  const num = n >= 1000 ? formatCount(n).replace(/\.0(?=[KMB])/, '') : n.toLocaleString(undefined, { maximumFractionDigits: 2 });
  return !tip.symbol || tip.symbol.toUpperCase() === 'DHB' ? num : `${num} ${tip.symbol}`;
}

/** The gold coin: Riftn's mark struck into a gold disc. */
export function GoldCoin({ className }: { className?: string }) {
  return <img src={dehubCoin} className={cn('dh-gold-coin', className)} alt="" aria-hidden />;
}

export function TipChip({ tip, className }: { tip: { amount: number; symbol: string }; className?: string }) {
  return (
    <span className={cn('dh-tip-chip', className)} data-tip-chip>
      <GoldCoin className="w-3.5 h-3.5" />
      {tipAmountLabel(tip)}
    </span>
  );
}

interface TipWallProps {
  postTotal?: number;
  rows: Comment[];
  /** The chip whose comment is open in the list. */
  openId: string | null;
  onToggle: (id: string) => void;
  /** The chip that just landed from this viewer's tip: drops in and glows. */
  landedId: string | null;
}

export const TipWall = memo(function TipWall({ postTotal, rows, openId, onToggle, landedId }: TipWallProps) {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const messageTotal = rows.reduce((sum, row) => sum + (row.tip && (!row.tip.symbol || row.tip.symbol.toUpperCase() === 'DHB') ? Number(row.tip.amount) || 0 : 0), 0);
  // The post total includes tips with no message. The wall can be fresher
  // than the post, so use the larger token total without counting tips twice.
  const tokenTotal = Math.max(Number(postTotal) || 0, messageTotal);
  if (!rows.length && !tokenTotal) return null;
  return (
    <section className="dh-tip-rail" aria-label={rows.length ? t('tip.wallLabel', 'Tip messages') : t('tip.railTitle', 'Tips')} data-tip-wall>
      <header className="dh-tip-rail-head">
        <GoldCoin className="w-4 h-4" />
        <span>{t('tip.railTitle', 'Tips')}</span>
        {tokenTotal > 0 ? (
          <span className="dh-tip-rail-total">{t('tip.railTotal', '{{amount}} tokens', { amount: amountText(tokenTotal) })}</span>
        ) : null}
      </header>
      {rows.length > 0 && <div className="dh-tip-rail-row">
        <AnimatePresence initial={false}>
          {rows.map((row, index) => {
            const id = String(row.id);
            const name = row.displayName || row.username || '';
            const avatar = row.avatar;
            const landed = id === landedId;
            // A tip sent without a message has no comment to open: the server
            // gives it a negative id (see the tip_wall API).
            const silent = Number(row.id) < 0;
            return (
              <motion.button
                key={id}
                type="button"
                layout={!reduceMotion}
                initial={reduceMotion ? false : { opacity: 0, y: -16, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ type: 'spring', stiffness: 420, damping: 30, mass: 0.8 }}
                onClick={silent ? undefined : () => onToggle(id)}
                aria-disabled={silent || undefined}
                aria-pressed={silent ? undefined : openId === id}
                aria-label={`${name}, ${row.tip ? tipAmountLabel(row.tip) : ''}: ${row.text || ''}`}
                className={cn('dh-tip-pill', silent && 'is-silent', index === 0 && 'is-top', openId === id && 'is-open', landed && 'dh-land-glow')}
                data-tip-card={id}
              >
                {avatar ? <img src={avatar} alt="" className="dh-tip-pill-avatar" /> : <span className="dh-tip-pill-avatar" aria-hidden>{name.slice(0, 1).toUpperCase()}</span>}
                {row.tip ? (
                  <span className="dh-tip-pill-tag">
                    <GoldCoin className="dh-tip-pill-coin" />
                    <span className="dh-tip-pill-amount">{shortAmount(row.tip)}</span>
                  </span>
                ) : null}
                <span className="dh-tip-pill-text">{row.text || (row.imageUrl ? 'GIF' : name)}</span>
              </motion.button>
            );
          })}
        </AnimatePresence>
      </div>}
    </section>
  );
});
