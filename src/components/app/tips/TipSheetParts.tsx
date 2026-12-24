/**
 * The parts of the tip sheet, shared by every place a tip or a live gift is
 * sent from: who it is for and what the sender holds, one big amount, the
 * gifts or quick amounts, a message, one pay button, and the sent state.
 *
 * Nothing here reads a wallet or pays; the sheets that use these own that.
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Globe, Lock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { buildAvatarUrl } from '@/lib/media-url';
import { formatCount } from '@/lib/format-count';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { ButtonLoader } from '@/components/app/DeHubLoader';
import type { GiftTier } from '@/lib/live/gift-tiers';

/** A still of each gift, drawn from the same art the gift plays with. */
const giftThumb = (key: string) => `/gift-show/thumbs/${key}.webp`;

/** Their picture, or the letter tile every list of people draws for them. */
export function TipFace({ name, address, avatarUrl, className }: { name?: string; address?: string; avatarUrl?: string | null; className?: string }) {
  const [broken, setBroken] = useState(false);
  const face = avatarUrl && !broken ? buildAvatarUrl(address ?? '', avatarUrl) : undefined;
  if (face) {
    return <img src={face} alt="" onError={() => setBroken(true)} className={cn('shrink-0 rounded-full object-cover', className)} />;
  }
  const letter = Array.from((name ?? '').replace(/^@/, '').trim())[0]?.toUpperCase() ?? '';
  return (
    <span aria-hidden className={cn('flex shrink-0 items-center justify-center rounded-full bg-zinc-800 text-[15px] font-semibold leading-none text-zinc-300', className)}>
      {letter}
    </span>
  );
}

/** Who the tip is for, and under it what the sender has to give. */
export function TipSheetHeader({ face, title, line, close }: { face: ReactNode; title: ReactNode; line?: ReactNode; close: ReactNode }) {
  return (
    <div data-tip-head className="flex items-center gap-3 pb-2 pt-4">
      {face}
      <div className="min-w-0 flex-1 text-left">
        {title}
        {line ? <p className="truncate text-xs leading-4 text-white/60">{line}</p> : null}
      </div>
      {close}
    </div>
  );
}

/** Typed digits read with their separators; anything else is shown as typed. */
const withSeparators = (raw: string) => (/^\d{4,}$/.test(raw) ? Number(raw).toLocaleString('en-US') : raw);

/** The amount: one big number in the middle of the sheet, typed in place. */
export function TipAmountField({ value, onChange, unit, note, warn, label }: {
  value: string;
  onChange: (next: string) => void;
  unit: ReactNode;
  /** What this amount does, e.g. the gift it plays. */
  note?: ReactNode;
  warn?: ReactNode;
  label: string;
}) {
  return (
    <div data-tip-amount className="flex flex-col items-center pb-1 pt-3">
      <input
        type="text"
        inputMode="decimal"
        aria-label={label}
        placeholder="0"
        value={withSeparators(value)}
        onChange={(e) => onChange(e.target.value.replace(/[,\s]/g, ''))}
        className="w-full bg-transparent text-center text-5xl font-semibold leading-[56px] tabular-nums text-white caret-current outline-none placeholder:text-white/25"
      />
      <p className="flex items-center gap-1.5 text-[13px] leading-5 text-white/60">{unit}</p>
      <p className={cn('min-h-4 text-xs leading-4', warn ? 'text-red-400' : 'text-white/60')}>{warn || note}</p>
    </div>
  );
}

/** The gifts of a live, each shown by a still of what it plays. */
export function TipGiftStrip({ tiers, selected, onPick, nameOf }: {
  tiers: readonly GiftTier[];
  selected: number | null;
  onPick: (tier: GiftTier) => void;
  nameOf: (tier: GiftTier) => string;
}) {
  return (
    <div
      data-tip-gifts
      data-vaul-no-drag
      className="-mx-4 flex snap-x scroll-px-4 gap-2 overflow-x-auto overscroll-x-contain px-4 pb-1 [scrollbar-width:none] [touch-action:pan-x] sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0"
    >
      {tiers.map((tier) => {
        const on = selected === tier.min;
        return (
          <button
            key={tier.key}
            type="button"
            data-gift-tier={tier.key}
            aria-pressed={on}
            onClick={() => onPick(tier)}
            className="group w-[112px] shrink-0 snap-start text-left transition-transform active:scale-[0.97] sm:w-auto"
          >
            <span className={cn(
              'block overflow-hidden rounded-[10px] ring-1 ring-inset transition-shadow',
              on ? 'ring-2 ring-white' : 'ring-white/10',
            )}>
              <img
                src={giftThumb(tier.key)}
                alt=""
                loading="lazy"
                draggable={false}
                className={cn('aspect-[4/3] w-full object-cover transition-opacity', on ? 'opacity-100' : 'opacity-80 [@media(hover:hover)]:group-hover:opacity-100')}
              />
            </span>
            <span className={cn('mt-1.5 block truncate text-[11px] font-semibold leading-4', on ? 'text-white' : 'text-white/80')}>{nameOf(tier)}</span>
            <span className="block text-[11px] leading-4 tabular-nums text-white/60">{formatCount(tier.min)}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Quick amounts for a tip that is not a live gift, in one row. */
export function TipAmountChips({ amounts, selected, onPick, max }: {
  /** The whole ladder, smallest first. The row shows as many as the width holds. */
  amounts: readonly number[];
  selected: number | null;
  onPick: (amount: number) => void;
  /** The "everything I have" chip, when there is something to send. */
  max?: { label: string; onPick: () => void };
}) {
  const row = useRef<HTMLDivElement>(null);
  const ruler = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(amounts.length);

  /* One row, edge to edge, on every screen: a phone gets the first few
     amounts, a wide sheet gets the rest of the ladder, and neither is left
     with a gap after the last one or a chip cut in half. */
  useLayoutEffect(() => {
    const el = row.current;
    const sizes = ruler.current;
    if (!el || !sizes) return;
    const measure = () => {
      const room = el.clientWidth;
      const widths = Array.from(sizes.children, (chip) => (chip as HTMLElement).offsetWidth);
      if (!room || !widths.some(Boolean)) return setFit(amounts.length);
      const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
      const tail = max ? widths[widths.length - 1] + gap : 0;
      let used = tail;
      let count = 0;
      for (let n = 0; n < amounts.length; n += 1) {
        used += widths[n] + (n ? gap : 0);
        if (used > room) break;
        count = n + 1;
      }
      setFit(Math.max(1, count));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [amounts, max?.label]);

  return (
    <div className="relative">
      <div ref={row} data-tip-chips data-vaul-no-drag className="flex items-center justify-between gap-2">
        {amounts.slice(0, fit).map((value) => (
          <button
            key={value}
            type="button"
            data-kit-chip
            data-active={selected === value}
            aria-pressed={selected === value}
            onClick={() => onPick(value)}
            className="shrink-0 tabular-nums"
          >
            {formatCount(value)}
          </button>
        ))}
        {max ? (
          <button type="button" data-kit-chip data-active={false} onClick={max.onPick} className="shrink-0">
            {max.label}
          </button>
        ) : null}
      </div>
      {/* The same chips, unseen, so the row knows how wide each one is. */}
      <div ref={ruler} data-tip-chips aria-hidden className="pointer-events-none invisible absolute left-0 top-0 flex gap-2">
        {amounts.map((value) => (
          <span key={value} data-kit-chip data-active={false} className="shrink-0 tabular-nums">{formatCount(value)}</span>
        ))}
        {max ? <span data-kit-chip data-active={false} className="shrink-0">{max.label}</span> : null}
      </div>
    </div>
  );
}

/** The line that goes with the tip, and who gets to read it. */
export function TipMessageField({ id, value, onChange, placeholder, isPrivate, onTogglePrivate, privateLabel, publicLabel, maxLength, trailing }: {
  id: string;
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
  /** Who may read it. Left out where the line is always public (a live gift's spoken line). */
  isPrivate?: boolean;
  onTogglePrivate?: () => void;
  privateLabel?: string;
  publicLabel?: string;
  maxLength: number;
  /** Shown only near the limit. */
  trailing?: ReactNode;
}) {
  return (
    <div data-tip-message className="flex items-end gap-2 rounded-xl bg-white/[0.06] py-1.5 pl-3 pr-1.5 ring-1 ring-inset ring-white/10">
      <textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={value.length > 34 || value.includes('\n') ? 2 : 1}
        maxLength={maxLength}
        enterKeyHint="send"
        aria-label={placeholder}
        placeholder={placeholder}
        className="block min-w-0 flex-1 resize-none bg-transparent py-1.5 text-[16px] leading-5 text-white outline-none placeholder:text-white/45 sm:text-[15px]"
      />
      {trailing}
      {onTogglePrivate ? (
        <button
          type="button"
          onClick={onTogglePrivate}
          aria-pressed={!!isPrivate}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-white/80 transition-colors [@media(hover:hover)]:hover:bg-white/10"
        >
          {isPrivate ? <Lock className="h-3.5 w-3.5" /> : <Globe className="h-3.5 w-3.5" />}
          <span className="max-w-[96px] truncate">{isPrivate ? privateLabel : publicLabel}</span>
        </button>
      ) : null}
    </div>
  );
}

/** The one button that pays. It says what it sends. */
export function TipPayButton({ label, busyLabel, busy, disabled, onClick }: { label: ReactNode; busyLabel: ReactNode; busy: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <KitButton data-tip-pay className="!h-12 w-full !text-[15px]" onClick={onClick} disabled={disabled || busy} aria-busy={busy}>
      {busy ? <><ButtonLoader />{busyLabel}</> : label}
    </KitButton>
  );
}

/** After a tip that plays no gift: who got what, and the way on. */
export function TipSent({ face, title, line, again, done }: {
  face: ReactNode;
  title: ReactNode;
  line: ReactNode;
  again: { label: string; onClick: () => void };
  done: { label: string; onClick: () => void };
}) {
  return (
    <div data-tip-sent className="flex flex-col items-center pb-1 pt-8 text-center">
      <span className="relative animate-in fade-in zoom-in-95 duration-300">
        {face}
        <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-white ring-2 ring-black/60 animate-in zoom-in-50 duration-300 [animation-delay:160ms] [animation-fill-mode:backwards]">
          <Check className="h-3.5 w-3.5" strokeWidth={3} />
        </span>
      </span>
      <p className="mt-4 text-[28px] font-semibold leading-8 tabular-nums text-white animate-in fade-in slide-in-from-bottom-1 duration-300 [animation-delay:80ms] [animation-fill-mode:backwards]">{title}</p>
      <p className="mt-1 text-[13px] leading-5 text-white/60 animate-in fade-in duration-300 [animation-delay:140ms] [animation-fill-mode:backwards]">{line}</p>
      <div className="mt-7 flex w-full gap-2">
        <KitButton variant="quiet" className="!h-12 flex-1" onClick={again.onClick}>{again.label}</KitButton>
        <KitButton className="!h-12 flex-1" onClick={done.onClick}>{done.label}</KitButton>
      </div>
    </div>
  );
}
