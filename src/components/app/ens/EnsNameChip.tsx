/**
 * A .eth name written in a chat, DM or comment.
 *
 * The name becomes a small chip with the name's picture. Tap it on a phone and
 * a card slides up; hover or click it with a mouse and the same card opens
 * beside it. The card shows what the name's holder published on Ethereum
 * (picture, bio, site, X, GitHub, Telegram) and the Riftn account behind the
 * address, if there is one. Data comes from our API (`/api/ens/card`), which
 * reads a free public node and remembers each name for a day.
 */
import { lazy, Suspense, useContext, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { QueryClientContext, useQuery } from '@tanstack/react-query';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { apiCall } from '@/lib/api/dehub/core';

const EnsCardBody = lazy(() => import('./EnsCardPanel'));
const EnsCardSheet = lazy(() => import('./EnsCardPanel').then((m) => ({ default: m.EnsCardSheet })));

export interface EnsCardAccount {
  username: string;
  displayName: string | null;
  avatar: string | null;
  address: string;
  verified: boolean;
}

export interface EnsCard {
  name: string;
  address: string;
  avatar: string | null;
  header: string | null;
  description: string | null;
  url: string | null;
  twitter: string | null;
  github: string | null;
  telegram: string | null;
  account: EnsCardAccount | null;
}

/** `name.eth` or `sub.name.eth`, letters/digits/hyphens per label, written on its own (no path). */
export const ENS_NAME_REGEX = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+eth$/i;

export function isEnsName(value: string): boolean {
  return value.length >= 7 && value.length <= 100 && ENS_NAME_REGEX.test(value);
}

export function shortAddress(address: string): string {
  return address.length > 12 ? `${address.slice(0, 6)}…${address.slice(-4)}` : address;
}

async function fetchEnsCard(name: string): Promise<EnsCard | null> {
  try {
    const res = await apiCall<{ status: boolean; result: EnsCard }>('/api/ens/card', { params: { name }, timeoutMs: 12000 });
    return res?.result ?? null;
  } catch (err) {
    // A name that does not exist is an answer, not an error: show it plain.
    if ((err as { httpStatus?: number })?.httpStatus === 404) return null;
    throw err;
  }
}

export function useEnsCard(name: string, enabled = true) {
  return useQuery({
    queryKey: ['ens-card', name.toLowerCase()],
    queryFn: () => fetchEnsCard(name.toLowerCase()),
    enabled,
    staleTime: 60 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
    retry: 1,
  });
}

function hoverOnly() {
  return typeof window !== 'undefined' && window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
}

export function EnsAvatar({ card, name, size }: { card?: EnsCard | null; name: string; size: number }) {
  const [broken, setBroken] = useState(false);
  const radius = Math.round(size * 0.2);
  if (card?.avatar && !broken) {
    return (
      <img
        src={card.avatar}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        onError={() => setBroken(true)}
        className="shrink-0 object-cover bg-white/10"
        style={{ width: size, height: size, borderRadius: radius }}
      />
    );
  }
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center bg-white/15 font-bold text-white"
      style={{ width: size, height: size, borderRadius: radius, fontSize: Math.round(size * 0.5) }}
    >
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

/** The inline chip. `name` is the text exactly as typed. */
export function EnsNameChip({ name }: { name: string }) {
  // A few surfaces render text outside the app's query provider (tests, the
  // state gallery): there the name stays plain text.
  if (!useContext(QueryClientContext)) return <>{name}</>;
  return <EnsNameChipLive name={name} />;
}

function EnsNameChipLive({ name }: { name: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState(false);
  const hoverTimer = useRef<number | null>(null);
  // Only the chip's own picture is fetched up front, and only once it is on
  // screen long enough to be hovered or tapped: the query is shared, so the
  // card that opens next has its data already.
  const [wanted, setWanted] = useState(false);
  const query = useEnsCard(name, wanted || open || sheet);
  const clear = () => {
    if (hoverTimer.current != null) window.clearTimeout(hoverTimer.current);
    hoverTimer.current = null;
  };

  const chip = (
    <span
      role="button"
      tabIndex={0}
      data-no-navigate="true"
      data-ens-chip=""
      aria-label={t('ensCard.chipLabel', { defaultValue: '{{name}}, show details', name })}
      className="inline-flex max-w-full cursor-pointer items-center gap-[5px] rounded-lg border py-px pl-0.5 pr-[7px] align-[-3px] font-bold leading-5 [@media(hover:hover)]:hover:brightness-110"
      // Tinted from the text colour, so it reads on dark bubbles, white bubbles and light themes alike.
      style={{ background: 'color-mix(in srgb, currentColor 12%, transparent)', borderColor: 'color-mix(in srgb, currentColor 22%, transparent)' }}
      ref={(el) => {
        if (!el || wanted || typeof IntersectionObserver === 'undefined') return;
        const io = new IntersectionObserver((entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            setWanted(true);
            io.disconnect();
          }
        }, { rootMargin: '200px' });
        io.observe(el);
      }}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        clear();
        if (hoverOnly()) setOpen((v) => !v);
        else setSheet(true);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (hoverOnly()) setOpen(true);
          else setSheet(true);
        }
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onPointerEnter={(e) => {
        if (e.pointerType !== 'mouse') return;
        clear();
        hoverTimer.current = window.setTimeout(() => setOpen(true), 300);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== 'mouse') return;
        clear();
        hoverTimer.current = window.setTimeout(() => setOpen(false), 200);
      }}
    >
      <span className="inline-flex shrink-0 [&>*]:!rounded-[5px]">
        <EnsAvatar card={query.data} name={name} size={16} />
      </span>
      <span className="truncate">{name}</span>
    </span>
  );

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>{chip}</PopoverTrigger>
        <PopoverContent
          side="top"
          align="start"
          className="w-[300px] rounded-xl p-3"
          data-glass-menu=""
          onOpenAutoFocus={(e) => e.preventDefault()}
          onClick={(e) => e.stopPropagation()}
          onPointerEnter={clear}
          onPointerLeave={(e) => {
            if (e.pointerType !== 'mouse') return;
            clear();
            hoverTimer.current = window.setTimeout(() => setOpen(false), 200);
          }}
        >
          <Suspense fallback={<span className="block h-24" />}><EnsCardBody name={name} close={() => setOpen(false)} /></Suspense>
        </PopoverContent>
      </Popover>
      {sheet && (
        <Suspense fallback={null}>
          <EnsCardSheet name={name} open={sheet} onOpenChange={setSheet} />
        </Suspense>
      )}
    </>
  );
}
