import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronUp, List, Loader2, Pin } from "lucide-react";
import X from "@/components/ui/cut-icons/close";
import { cn } from '@/lib/utils';

/*
 * The group chat's pinned row. It sits flush under the chat toolbar, OUTSIDE
 * the scrolling message list, so no message can ever scroll behind, beside or
 * above it. It is a solid theme surface (card + border), never translucent.
 *
 * Several pins: a segmented count shows which one is on screen, the arrows
 * step through them, a tap jumps to the message, and the list button opens
 * every pin. Collapsing shrinks the row to one line; the choice is this
 * browser's only (there is no server field for it).
 */

export interface PinBarMessage {
  id: string;
  pinned_at: string | null;
  sender: string;
  preview: string;
}

export interface CommunityPinBarProps {
  pins: PinBarMessage[];
  canUnpin: boolean;
  pendingId: string | null;
  /** Pins pinned after this time show the unread dot. */
  seenAt?: string | null;
  onJump: (id: string) => void;
  onUnpin: (id: string) => void;
  onOpenList: () => void;
  onSeen?: (pinnedAt: string) => void;
}

const COLLAPSE_KEY = 'riftn:community-pin-collapsed';

export function CommunityPinBar({ pins, canUnpin, pendingId, seenAt, onJump, onUnpin, onOpenList, onSeen }: CommunityPinBarProps) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(COLLAPSE_KEY) === '1'; } catch { return false; }
  });
  const swipeX = useRef<number | null>(null);
  const ids = useMemo(() => pins.map(p => p.id).join(','), [pins]);
  // A new or removed pin starts again at the newest one.
  useEffect(() => { setIndex(0); }, [ids]);
  if (!pins.length) return null;
  const at = Math.min(index, pins.length - 1);
  const pin = pins[at];
  const unread = !!seenAt && pins.some(p => (p.pinned_at ?? '') > seenAt);
  const step = (d: number) => setIndex(i => (i + d + pins.length) % pins.length);
  const toggle = () => setCollapsed(c => {
    try { localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1'); } catch { /* private mode */ }
    return !c;
  });

  return (
    <div
      data-community-pin-bar
      data-collapsed={collapsed ? '' : undefined}
      role="region"
      aria-label={t('communities.chat.pinnedMessages', { defaultValue: 'Pinned messages' })}
      className="relative z-10 flex w-full shrink-0 items-stretch gap-2.5 border-b border-border bg-card px-4 py-2 text-card-foreground"
      onTouchStart={(e) => { swipeX.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        const x0 = swipeX.current;
        const dx = x0 == null ? 0 : e.changedTouches[0].clientX - x0;
        if (pins.length > 1 && Math.abs(dx) > 40) step(dx < 0 ? 1 : -1);
      }}
    >
      {pins.length > 1 && !collapsed && (
        <div data-pin-segments className="flex w-[3px] shrink-0 flex-col gap-[2px] py-0.5" aria-hidden>
          {pins.map((p, i) => (
            <span key={p.id} className={cn('flex-1 rounded-full', i === at ? 'bg-primary' : 'bg-border')} />
          ))}
        </div>
      )}
      <span className="relative mt-0.5 shrink-0">
        <Pin className="h-4 w-4 text-muted-foreground" />
        {unread && <span data-pin-unread className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-primary" />}
      </span>
      <button
        type="button"
        onClick={() => { onJump(pin.id); if (pin.pinned_at) onSeen?.(pin.pinned_at); }}
        className="min-w-0 flex-1 text-left"
        title={t('communities.chat.jumpToPinned', { defaultValue: 'Jump to the pinned message' })}
      >
        {!collapsed && (
          <span className="block text-[11px] font-bold text-muted-foreground">
            {pins.length > 1
              ? t('communities.chat.pinnedCount', { defaultValue: 'Pinned message {{n}} of {{total}}', n: at + 1, total: pins.length })
              : t('communities.chat.pinnedMessage', { defaultValue: 'Pinned message' })}
          </span>
        )}
        <span data-pin-preview className="block truncate text-[13px] text-card-foreground">
          <span className="font-medium text-card-foreground">{pin.sender}</span>{' '}{pin.preview}
        </span>
      </button>
      {pins.length > 1 && !collapsed && (
        <span className="flex shrink-0 flex-col justify-center">
          <button type="button" data-pin-prev onClick={() => step(-1)} aria-label={t('common.previous', { defaultValue: 'Previous' })} className="rounded p-0.5 text-muted-foreground hover:text-card-foreground"><ChevronUp className="h-3 w-3" /></button>
          <button type="button" data-pin-next onClick={() => step(1)} aria-label={t('common.next', { defaultValue: 'Next' })} className="rounded p-0.5 text-muted-foreground hover:text-card-foreground"><ChevronDown className="h-3 w-3" /></button>
        </span>
      )}
      <button type="button" data-pin-list onClick={onOpenList} aria-label={t('communities.chat.allPins', { defaultValue: 'All pinned messages' })} className="shrink-0 self-center rounded-lg p-1 text-muted-foreground hover:bg-accent hover:text-accent-foreground">
        <List className="h-3.5 w-3.5" />
      </button>
      <button type="button" data-pin-collapse onClick={toggle} aria-expanded={!collapsed} aria-label={collapsed ? t('common.expand', { defaultValue: 'Expand' }) : t('common.collapse', { defaultValue: 'Collapse' })} className="shrink-0 self-center rounded-lg p-1 text-muted-foreground hover:bg-accent hover:text-accent-foreground">
        {collapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
      </button>
      {canUnpin && (
        <button
          type="button"
          data-pin-unpin
          onClick={() => onUnpin(pin.id)}
          disabled={pendingId === pin.id}
          className="shrink-0 self-center rounded-lg p-1 text-muted-foreground hover:bg-accent hover:text-accent-foreground disabled:opacity-50"
          aria-label={t('communities.chat.unpin', { defaultValue: 'Unpin' })}
        >
          {pendingId === pin.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <X className="h-3.5 w-3.5" />}
        </button>
      )}
    </div>
  );
}
