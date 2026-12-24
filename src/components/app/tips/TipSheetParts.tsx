/**
 * The parts of the tip sheet, shared by every place a tip or a live gift is
 * sent from: who it is for and what the sender holds, the gifts or amounts to
 * pick from, a note, one pay button, and the sent state. `TipFlow` puts them
 * in order, a step at a time.
 *
 * Nothing here reads a wallet or pays; the sheets that use these own that.
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Globe, Lock } from 'lucide-react';
import Back from '@/components/ui/cut-icons/back';
import Close from '@/components/ui/cut-icons/close';
import { DrawerClose } from '@/components/ui/drawer';
import { cn } from '@/lib/utils';
import { buildAvatarUrl } from '@/lib/media-url';
import { formatCount } from '@/lib/format-count';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { ButtonLoader } from '@/components/app/DeHubLoader';
import type { GiftTier } from '@/lib/live/gift-tiers';
import { tipKeyPlace } from './tip-key-place';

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

/** Where a corner control of the sheet sits: the same distance from the top as from its side. */
const CORNER = 'absolute top-2 z-10';
const CORNER_BUTTON = 'flex h-10 w-10 shrink-0 items-center justify-center text-white/80 transition-transform active:scale-95 disabled:opacity-45';

/** The way back to the step before, in the sheet's top left corner. */
export function TipBackButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" data-tip-back aria-label={label} onClick={onClick} disabled={disabled} className={CORNER_BUTTON}>
      <Back className="h-5 w-5" />
    </button>
  );
}

/**
 * Who the tip is for, and under it what the sender has to give: their picture,
 * then their name, in the middle like everything below them.
 *
 * `close` and `back` sit in the sheet's own corners, not the column's, and
 * stay put while the sheet scrolls.
 */
export function TipSheetHeader({ face, title, line, close, back }: { face?: ReactNode; title: ReactNode; line?: ReactNode; close: ReactNode; back?: ReactNode }) {
  return (
    <div data-tip-head className={cn('flex flex-col items-center px-10 pb-2 text-center', face ? 'pt-5' : 'pt-[18px]')}>
      {face}
      <div className={cn('min-w-0 max-w-full', face && 'mt-2')}>
        {title}
        {line ? <p className="truncate text-xs leading-4 text-white/60">{line}</p> : null}
      </div>
      {back ? <div className={cn(CORNER, 'left-2')}>{back}</div> : null}
      <div data-tip-close className={cn(CORNER, 'right-2')}>{close}</div>
    </div>
  );
}

/** The way out, in the sheet's top right corner. */
export function TipCloseButton({ label }: { label: string }) {
  return (
    <DrawerClose data-drawer-close aria-label={label} className={CORNER_BUTTON}>
      <Close className="h-5 w-5" />
    </DrawerClose>
  );
}

/**
 * The steps of the sheet, one at a time, in one size.
 *
 * The first step sets the height and the ones after it keep it, so the sheet
 * does not move as the sender goes through it. A step that needs more room
 * (buying tokens by card) grows the sheet rather than snapping it, and each
 * step arrives from the side it was reached from.
 */
export function TipStages({ stage, first, back, children }: { stage: string; first: string; back: boolean; children: ReactNode }) {
  const inner = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  const [base, setBase] = useState<number | null>(null);
  const stageNow = useRef(stage);
  stageNow.current = stage;

  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    const measure = () => {
      const tall = el.offsetHeight;
      setHeight(tall || null);
      if (tall && stageNow.current === first) setBase(tall);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [first]);

  return (
    <div
      data-tip-stages
      style={height == null ? undefined : { height }}
      /* Out to the sheet's edges, so rows that run off the side are cut there and not at the column. */
      className="-mx-4 overflow-hidden px-4 transition-[height] duration-200 ease-out motion-reduce:transition-none"
    >
      <div ref={inner}>
        <div
          key={stage}
          data-tip-stage={stage}
          style={stage === first || base == null ? undefined : { minHeight: base }}
          className={cn('flex flex-col animate-in fade-in duration-200 motion-reduce:animate-none', back ? 'slide-in-from-left-3' : 'slide-in-from-right-3')}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

/**
 * Two rows of options that run off the side: the sheet stays one height
 * however many there are, and each option gets room to be looked at.
 * A mouse gets arrows, since it has no way to push a row sideways.
 */
function TipSideRows({ children, mark, label }: { children: ReactNode; mark: Record<string, string | boolean>; label: { back: string; on: string } }) {
  const rows = useRef<HTMLDivElement>(null);
  const [ends, setEnds] = useState({ start: true, end: true });

  useLayoutEffect(() => {
    const el = rows.current;
    if (!el) return;
    const read = () => setEnds({ start: el.scrollLeft <= 1, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 });
    read();
    el.addEventListener('scroll', read, { passive: true });
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read);
    watch?.observe(el);
    return () => { el.removeEventListener('scroll', read); watch?.disconnect(); };
  }, []);

  const push = (way: 1 | -1) => {
    const el = rows.current;
    el?.scrollBy({ left: way * el.clientWidth * 0.8, behavior: 'smooth' });
  };
  const ARROW = 'absolute top-1/2 z-[1] hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/70 text-white ring-1 ring-inset ring-white/15 transition-opacity [@media(hover:hover)]:flex';

  return (
    <div className="relative">
      <div
        ref={rows}
        {...mark}
        data-vaul-no-drag
        /* On a phone the rows run off the sheet's own edge. A wider sheet has
           no edge there to run off, so they fade out at the column instead. */
        className="-mx-4 grid snap-x grid-flow-col grid-rows-2 scroll-px-4 gap-2 overflow-x-auto overscroll-x-contain px-4 [scrollbar-width:none] [touch-action:pan-x] sm:[mask-image:linear-gradient(to_right,transparent,#000_16px,#000_calc(100%-16px),transparent)] [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </div>
      {ends.start ? null : (
        <button type="button" data-keep-dark aria-label={label.back} onClick={() => push(-1)} className={cn(ARROW, 'left-0')}><Back className="h-4 w-4" /></button>
      )}
      {ends.end ? null : (
        <button type="button" data-keep-dark aria-label={label.on} onClick={() => push(1)} className={cn(ARROW, 'right-0')}><Back className="h-4 w-4 rotate-180" /></button>
      )}
    </div>
  );
}

/** Typed digits read with their separators; anything else is shown as typed. */
const withSeparators = (raw: string) => (/^\d{4,}$/.test(raw) ? Number(raw).toLocaleString('en-US') : raw);

/** The amount: one big number in the middle of the sheet, typed in place. */
export function TipAmountField({ value, onChange, unit, note, warn, label, autoFocus }: {
  value: string;
  onChange: (next: string) => void;
  /** The step is only this field: the keyboard comes up with it. */
  autoFocus?: boolean;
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
        autoFocus={autoFocus}
        value={withSeparators(value)}
        onChange={(e) => onChange(e.target.value.replace(/[,\s]/g, ''))}
        className="w-full bg-transparent text-center text-5xl font-semibold leading-[56px] tabular-nums text-white caret-current outline-none placeholder:text-white/25"
      />
      <p className="flex items-center gap-1.5 text-[13px] leading-5 text-white/60">{unit}</p>
      <p className={cn('min-h-4 text-xs leading-4', warn ? 'text-red-400' : 'text-white/60')}>{warn || note}</p>
    </div>
  );
}

/** What was picked, read back in one figure. */
export function TipAmountShown({ value, unit, note, warn }: { value: ReactNode; unit: ReactNode; note?: ReactNode; warn?: ReactNode }) {
  return (
    <div data-tip-amount className="flex flex-col items-center text-center">
      <p className="text-[40px] font-semibold leading-[44px] tabular-nums text-white">{value}</p>
      <p className="flex items-center gap-1.5 text-[13px] leading-5 text-white/60">{unit}</p>
      {warn || note ? <p className={cn('text-xs leading-4', warn ? 'text-red-400' : 'text-white/60')}>{warn || note}</p> : null}
    </div>
  );
}

/** The still of one gift. */
export function TipGiftPicture({ tierKey, className }: { tierKey: string; className?: string }) {
  return <img src={giftThumb(tierKey)} alt="" draggable={false} className={cn('aspect-[4/3] rounded-[10px] object-cover ring-1 ring-inset ring-white/10', className)} />;
}

/** The gifts of a live, each shown by a still of what it plays. Tapping one is the pick. */
export function TipGiftGrid({ tiers, selected, onPick, nameOf, priceOf, other, label }: {
  tiers: readonly GiftTier[];
  selected: number | null;
  onPick: (tier: GiftTier) => void;
  nameOf: (tier: GiftTier) => string;
  /** What it costs, when not in tokens. */
  priceOf?: (tier: GiftTier) => string;
  /** The last tile: an amount of the sender's own. */
  other: { label: string; onPick: () => void };
  label: { back: string; on: string };
}) {
  return (
    <TipSideRows mark={{ 'data-tip-gifts': true }} label={label}>
      {tiers.map((tier) => {
        const on = selected === tier.min;
        return (
          <button
            key={tier.key}
            type="button"
            data-gift-tier={tier.key}
            aria-pressed={on}
            onClick={() => onPick(tier)}
            className="group w-[160px] snap-start sm:w-[150px] text-left transition-transform active:scale-[0.97]"
          >
            <span className={cn(
              'block overflow-hidden rounded-xl ring-1 ring-inset transition-shadow',
              on ? 'ring-2 ring-white' : 'ring-white/10',
            )}>
              <img
                src={giftThumb(tier.key)}
                alt=""
                draggable={false}
                className="aspect-[4/3] w-full object-cover opacity-90 transition-opacity [@media(hover:hover)]:group-hover:opacity-100"
              />
            </span>
            <span className="mt-1.5 flex items-baseline justify-between gap-2">
              <span className="min-w-0 truncate text-xs font-semibold leading-4 text-white">{nameOf(tier)}</span>
              <span className="shrink-0 text-xs leading-4 tabular-nums text-white/60">{priceOf ? priceOf(tier) : formatCount(tier.min)}</span>
            </span>
          </button>
        );
      })}
      <button type="button" data-tip-other-amount onClick={other.onPick} className="group w-[160px] snap-start sm:w-[150px] transition-transform active:scale-[0.97]">
        <span className="flex aspect-[4/3] items-center justify-center rounded-xl px-3 text-center text-[13px] font-semibold leading-[18px] text-white/80 ring-1 ring-inset ring-white/10 transition-colors [@media(hover:hover)]:group-hover:bg-white/[0.06]">
          {other.label}
        </span>
      </button>
    </TipSideRows>
  );
}

const KEY_WIDTH = 112;
const KEY_GAP = 8;

/**
 * The amounts of a tip that is not a live gift, as keys to tap, each with the
 * coin it sends in its corner. The last key types another amount.
 * They read left to right, a screenful at a time: the first row, then the
 * second, then the next screenful.
 */
export function TipAmountGrid({ amounts, selected, onPick, unit, coin, other, label }: {
  amounts: readonly number[];
  selected: number | null;
  onPick: (amount: number) => void;
  unit: string;
  /** The picture of what is sent. */
  coin?: string;
  other: { label: string; onPick: () => void };
  label: { back: string; on: string };
}) {
  const box = useRef<HTMLDivElement>(null);
  const [across, setAcross] = useState(3);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    /* The rows run 16px past this box on each side. A key counts once half of it shows: the eye reads it as part of the screenful. */
    const read = () => setAcross(Math.max(1, Math.floor((el.clientWidth + 16 + KEY_GAP + KEY_WIDTH / 2) / (KEY_WIDTH + KEY_GAP))));
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const count = amounts.length + 1;
  const KEY = 'relative flex h-[88px] w-[112px] snap-start flex-col overflow-hidden rounded-xl ring-1 ring-inset transition-[transform,background-color] active:scale-[0.97]';
  return (
    <div ref={box}>
      <TipSideRows mark={{ 'data-tip-amounts': true }} label={label}>
        {amounts.map((value, i) => {
          const on = selected === value;
          return (
            <button
              key={value}
              type="button"
              data-tip-amount-key={value}
              aria-pressed={on}
              onClick={() => onPick(value)}
              style={tipKeyPlace(i, count, across)}
              className={cn(KEY, 'items-start pl-3 pt-2.5 text-left', on ? 'bg-white/[0.14] ring-white/60' : 'bg-white/[0.06] ring-white/10 [@media(hover:hover)]:hover:bg-white/10')}
            >
              {coin ? <img aria-hidden src={coin} alt="" draggable={false} className="pointer-events-none absolute -bottom-4 -right-4 h-14 w-14" /> : null}
              <span className="relative text-[22px] font-semibold leading-7 tabular-nums text-white">{formatCount(value)}</span>
              <span className="relative max-w-[64px] truncate text-[11px] leading-4 text-white/60">{unit}</span>
            </button>
          );
        })}
        <button type="button" data-tip-other-amount onClick={other.onPick} style={tipKeyPlace(amounts.length, count, across)} className={cn(KEY, 'items-center justify-center bg-transparent px-2 ring-white/10 [@media(hover:hover)]:hover:bg-white/[0.06]')}>
          <span className="max-w-full text-center text-[13px] font-semibold leading-[18px] text-white/80">{other.label}</span>
        </button>
      </TipSideRows>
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

/** The note of its own step: room to write on a phone, and who reads it under the words. */
export function TipNoteField({ id, value, onChange, placeholder, isPrivate, onTogglePrivate, privateLabel, publicLabel, maxLength, leading, trailing }: {
  id: string;
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
  isPrivate?: boolean;
  onTogglePrivate?: () => void;
  privateLabel?: string;
  publicLabel?: string;
  maxLength: number;
  /** Sits with the visibility switch, at the start of the row under the words. */
  leading?: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <div data-tip-message className="flex flex-1 flex-col rounded-xl bg-white/[0.06] p-3 ring-1 ring-inset ring-white/10">
      <textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={3}
        maxLength={maxLength}
        enterKeyHint="next"
        aria-label={placeholder}
        placeholder={placeholder}
        className="block min-h-[66px] w-full flex-1 resize-none bg-transparent text-[16px] leading-[22px] text-white outline-none placeholder:text-white/45"
      />
      {onTogglePrivate || leading || trailing ? (
        <div className="mt-1 flex min-h-8 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-3">
          {onTogglePrivate ? (
            <button
              type="button"
              onClick={onTogglePrivate}
              aria-pressed={!!isPrivate}
              className="-ml-1.5 inline-flex h-8 min-w-0 items-center gap-1.5 rounded-lg px-1.5 text-xs font-medium text-white/80 transition-colors [@media(hover:hover)]:hover:bg-white/10"
            >
              {isPrivate ? <Lock className="h-3.5 w-3.5 shrink-0" /> : <Globe className="h-3.5 w-3.5 shrink-0" />}
              <span className="truncate">{isPrivate ? privateLabel : publicLabel}</span>
            </button>
          ) : null}
          {leading}
          </div>
          {trailing}
        </div>
      ) : null}
    </div>
  );
}

/** Held in a step of the sheet while what it shows is fetched. */
export function TipPanelLoading() {
  return <div className="flex h-40 items-center justify-center"><ButtonLoader size={24} /></div>;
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
