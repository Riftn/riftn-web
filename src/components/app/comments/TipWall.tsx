/**
 * Tips on a post, as one line above the comments however many people tipped:
 * the faces of the biggest tippers, how many there are, and the total. Hover
 * (or click) opens the full list beside it on a computer; a tap opens it as a
 * sheet on a phone. The list is biggest tip first. A tip sent with a message
 * opens that comment (and its replies) at the top of the thread; one sent
 * without leads to the tipper's profile.
 *
 * This viewer's own tip lights the line up as it lands, the same glow every
 * new comment gets.
 */
import { memo, useEffect, useRef, useState } from 'react';
import { personMenu } from '@/lib/item-menu';
import { ChevronRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { useIsMobile } from '@/hooks/use-mobile';
import { profilePath } from '@/lib/profile-path';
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

/** "25K" / "250" / "5 USDC": the short figure, where space is tight. */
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
  /** The tip whose comment is open in the thread. */
  openId: string | null;
  onToggle: (id: string) => void;
  /** This viewer's tip that just landed: the line glows. */
  landedId: string | null;
}

const FACES = 5;

function TipperFace({ row }: { row: Comment }) {
  const name = row.displayName || row.username || '';
  return row.avatar
    ? <img src={row.avatar} alt="" loading="lazy" className="dh-tip-face" />
    : <span className="dh-tip-face" aria-hidden>{name.slice(0, 1).toUpperCase()}</span>;
}

function TipList({ rows, openId, onPick }: { rows: Comment[]; openId: string | null; onPick: (row: Comment) => void }) {
  return (
    <ol className="dh-tip-list" data-tip-list>
      {rows.map((row, index) => {
        const id = String(row.id);
        const name = row.displayName || row.username || '';
        const said = row.text || (row.imageUrl ? 'GIF' : '');
        return (
          <li key={id}>
            <button
              type="button"
              {...personMenu(row.username)} onClick={() => onPick(row)}
              aria-pressed={openId === id}
              aria-label={`${name}, ${row.tip ? tipAmountLabel(row.tip) : ''}${said ? `: ${said}` : ''}`}
              className={cn('dh-tip-list-row', openId === id && 'is-open')}
              data-tip-card={id}
            >
              <span className="dh-tip-list-rank">{index + 1}</span>
              <TipperFace row={row} />
              <span className="dh-tip-list-who">
                <span className="dh-tip-list-name">{name}</span>
                {said ? <span className="dh-tip-list-said">{said}</span> : null}
              </span>
              {row.tip ? <span className="dh-tip-line-total"><GoldCoin className="w-4 h-4" />{shortAmount(row.tip)}</span> : null}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export const TipWall = memo(function TipWall({ postTotal, rows, openId, onToggle, landedId }: TipWallProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const lineRef = useRef<HTMLButtonElement>(null);
  const timer = useRef<number>();
  // Hovering previews the list on a computer; a click keeps it open.
  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const messageTotal = rows.reduce((sum, row) => sum + (row.tip && (!row.tip.symbol || row.tip.symbol.toUpperCase() === 'DHB') ? Number(row.tip.amount) || 0 : 0), 0);
  // The post total includes tips with no message. The wall can be fresher
  // than the post, so use the larger token total without counting tips twice.
  const tokenTotal = Math.max(Number(postTotal) || 0, messageTotal);
  if (!rows.length && !tokenTotal) return null;

  const total = tokenTotal > 0 ? (
    <span className="dh-tip-line-total" aria-label={t('tip.railTotal', '{{amount}} tokens', { amount: amountText(tokenTotal) })}>
      <GoldCoin className="w-4 h-4" />
      {shortAmount({ amount: tokenTotal, symbol: 'DHB' })}
    </span>
  ) : null;
  // The total is known before the list of who tipped (or it stays private).
  if (!rows.length) return <div className="dh-tip-line" data-tip-wall><b>{t('tip.railTitle', 'Tips')}</b>{total}</div>;

  const seen = new Set<string>();
  const people = rows.filter((row) => {
    const who = (row.address || row.username || String(row.id)).toLowerCase();
    return !seen.has(who) && !!seen.add(who);
  });
  // A tip that just landed leads the faces for the moment it glows.
  const faces = [...people].sort((a, b) => Number(String(b.id) === landedId) - Number(String(a.id) === landedId)).slice(0, FACES);
  const tippers = t('tip.tippers', { count: people.length, shown: formatCount(people.length) });
  const open = pinned || hovered;
  const close = () => { window.clearTimeout(timer.current); setPinned(false); setHovered(false); };
  const hover = (on: boolean) => (e: React.PointerEvent) => {
    if (isMobile || e.pointerType !== 'mouse') return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setHovered(on), on ? 120 : 180);
  };
  const pick = (row: Comment) => {
    close();
    // A tip sent without a message has no comment to open (the server gives it
    // a negative id), so it leads to the person instead.
    if (Number(row.id) >= 0) onToggle(String(row.id));
    else if (row.username) navigate(profilePath(row.username.replace('@', '')));
  };
  const line = (
    <button
      ref={lineRef}
      type="button"
      className={cn('dh-tip-line', landedId && 'dh-land-glow')}
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={() => (pinned ? close() : setPinned(true))}
      onPointerEnter={hover(true)}
      onPointerLeave={hover(false)}
      data-tip-wall
    >
      <span className="dh-tip-faces">{faces.map((row) => <TipperFace key={String(row.id)} row={row} />)}</span>
      <b className="dh-tip-line-count">{tippers}</b>
      {total}
      <ChevronRight className="w-4 h-4 shrink-0 opacity-60 rtl:rotate-180" aria-hidden />
    </button>
  );
  const list = <TipList rows={rows} openId={openId} onPick={pick} />;

  if (isMobile) return (
    <>
      {line}
      <Drawer open={pinned} onOpenChange={(next) => { if (!next) close(); }}>
        <DrawerContent column glass className="border-t border-white/10 max-h-[80dvh]" data-tip-drawer>
          <DrawerHeader className="px-4 pb-2 pt-3">
            <DrawerTitle className="dh-tip-sheet-title flex items-center gap-3 text-base font-semibold">{tippers}{total}</DrawerTitle>
          </DrawerHeader>
          <div className="min-h-0 flex-1 overflow-y-auto pb-[max(16px,env(safe-area-inset-bottom))]">{list}</div>
        </DrawerContent>
      </Drawer>
    </>
  );
  return (
    <Popover open={open} onOpenChange={(next) => { if (!next) close(); }}>
      <PopoverAnchor asChild>{line}</PopoverAnchor>
      <PopoverContent
        align="end"
        className="w-80 overflow-hidden p-0"
        aria-label={tippers}
        onOpenAutoFocus={(e) => { if (!pinned) e.preventDefault(); }}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => { if (lineRef.current?.contains(e.target as Node)) e.preventDefault(); }}
        onPointerEnter={hover(true)}
        onPointerLeave={hover(false)}
        data-tip-popover
      >
        <div className="flex items-center justify-between px-3.5 pb-1.5 pt-3 text-sm"><b>{tippers}</b>{total}</div>
        <div className="max-h-80 overflow-y-auto pb-2">{list}</div>
      </PopoverContent>
    </Popover>
  );
});
