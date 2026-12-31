import { useEffect, useRef, useState, type ReactNode, type SyntheticEvent } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import Plus from '@/components/ui/cut-icons/add';
import { EmojiPanel } from '@/components/app/emoji/EmojiPanel';
import { pushRecent, recentFirst } from '@/lib/emoji';
import { ChevronRight, MoreHorizontal, X } from 'lucide-react';
import { InlineEmoji } from '@/components/app/emoji/EmojiText';
import { cn } from '@/lib/utils';
import { reactionEntries, reactorCount, type ReactorsSource } from './ChatReactorsList';
import { ChatReactorsDrawer } from './ChatReactorsDrawer';
import { ReactorFaces } from './ReactorFaces';
import { HOLD_EVENT, isTouchHold } from './chat-hold-event';
import '@/styles/chat-hold.css';

export { HOLD_EVENT, isTouchHold };

export interface ChatHoldAction {
  key: string;
  label: string;
  icon: ReactNode;
  onSelect: () => void;
  /** The one filled tile (Reply). */
  prime?: boolean;
  destructive?: boolean;
  /** A wide pill under the tiles (Delete, Ban) instead of a tile. */
  secondary?: boolean;
}

interface ChatHoldSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  preview?: { sender?: string | null; text?: string | null; image?: string | null };
  /** Quick reactions shown as the top row; null hides the row (signed out). */
  quickReactions: readonly string[] | null;
  /** Emoji the viewer already used on this message, drawn as selected. */
  mine?: readonly string[];
  onReact?: (emoji: string) => void;
  /** Show the "+" for the full emoji panel. Off where only a fixed set exists (comment reactions). */
  allowMore?: boolean;
  actions: ChatHoldAction[];
  /** Show the complete grid on first hold, including Reply. */
  showAllActions?: boolean;
  /** Keep the main actions in one swipeable row. */
  scrollActions?: boolean;
  /** Who reacted: a row above the tiles that opens the people sheet. */
  reactors?: ReactorsSource | null;
  meta?: string;
}


/** Up to five tiles sit in one row; six make two rows of three. */
const columns = (n: number) => (n <= 5 ? n : n === 6 ? 3 : 4);

const SLIDE = { type: 'tween', duration: 0.26, ease: [0.32, 0.72, 0, 1] } as const;

/**
 * React events from a portal still bubble through the component tree, so a
 * tap in this sheet would otherwise reach whatever rendered it: the comments
 * sheet's pull-to-close, a feed card's open-the-post tap, the row's own
 * reply-on-tap. The sheet keeps every touch to itself.
 */
const keep = (event: SyntheticEvent) => event.stopPropagation();
const KEEP = {
  onClick: keep, onPointerDown: keep, onPointerMove: keep, onPointerUp: keep, onPointerCancel: keep,
  onTouchStart: keep, onTouchMove: keep, onTouchEnd: keep, onMouseDown: keep, onMouseUp: keep,
  onContextMenu: keep, onWheel: keep, onKeyDown: keep,
};

export function ChatHoldSheet({ open, onOpenChange, preview, quickReactions, mine = [], onReact, allowMore = true, actions, showAllActions = false, scrollActions = false, reactors, meta }: ChatHoldSheetProps) {
  const { t } = useTranslation();
  // The people sheet outlives the hold sheet: a tap on the reactions row
  // closes this one and opens that one.
  const [who, setWho] = useState<ReactorsSource | null>(null);
  // Mounted from the first open on, so it can slide away; never per row before that.
  const [whoMounted, setWhoMounted] = useState(false);
  useEffect(() => { if (who) setWhoMounted(true); }, [who]);
  const reactorTotal = reactorCount(reactors?.reactions);
  const [expanded, setExpanded] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const pressedOff = useRef(false);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (!open) { setMoreOpen(false); setExpanded(false); }
    pressedOff.current = false;
    if (!open) return;
    window.dispatchEvent(new CustomEvent(HOLD_EVENT, { detail: true }));
    return () => { window.dispatchEvent(new CustomEvent(HOLD_EVENT, { detail: false })); };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onOpenChange(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpenChange]);

  const close = () => onOpenChange(false);
  // Only compact chat menus pull Reply out of the action grid.
  const reply = showAllActions ? undefined : actions.find((a) => a.key === 'reply');
  const others = actions.filter((a) => a !== reply);
  const mainActions = others.filter((a) => !a.secondary);
  const sideActions = others.filter((a) => a.secondary);
  // Their recent ones first, read on every open. A fixed set (comments) stays as it is.
  const [recentQuick, setRecentQuick] = useState<string[]>([]);
  if (open !== wasOpen.current) {
    wasOpen.current = open;
    if (open && allowMore && quickReactions) setRecentQuick(recentFirst(quickReactions));
  }
  const quick = !quickReactions ? null : allowMore && recentQuick.length ? recentQuick : quickReactions;
  const pick = (emoji: string) => {
    if (allowMore && !/^:.*:$/.test(emoji)) pushRecent(emoji);
    onReact?.(emoji);
    close();
  };

  if (typeof document === 'undefined') return null;
  const whoDrawer = (
    <ChatReactorsDrawer
      messageId={who ? (who.remoteMessageId ?? 'local') : null}
      local={!who?.remoteMessageId}
      reactions={who?.reactions}
      onClose={() => setWho(null)}
    />
  );
  return (<>{(who || whoMounted) && whoDrawer}{createPortal(
    <AnimatePresence>
      {open && (
        <motion.div key="chat-hold" exit={{ opacity: 1 }} transition={SLIDE} data-chat-hold-layer data-no-navigate data-swipe-back-ignore {...KEEP}>
          {/* Tap anywhere off the sheet to close. It eats the tap, so closing
              never also replies to, or opens, what was under the finger. */}
          <div
            aria-hidden
            className={cn('fixed inset-0 z-[200]', showAllActions && 'bg-black/45')}
            onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); pressedOff.current = true; }}
            // Only a tap that also started here: the finger lifting from the
            // hold that opened the sheet must not shut it again.
            onClick={(e) => { e.stopPropagation(); if (pressedOff.current) close(); pressedOff.current = false; }}
          />
          <motion.div
            role="menu"
            aria-label={t('chatHold.title', 'Message options')}
            initial={{ y: '110%' }}
            animate={{ y: 0 }}
            exit={{ y: '110%' }}
            transition={SLIDE}
            className={cn(
              'fixed inset-x-2 z-[201] mx-auto max-h-[80dvh] max-w-lg overflow-y-auto overscroll-contain rounded-[20px] px-3.5 pb-4 pt-2.5',
              showAllActions ? 'bottom-[calc(env(safe-area-inset-bottom,0px)+0.5rem)]' : 'bottom-[max(0.5rem,env(safe-area-inset-bottom))]',
            )}
            data-chat-hold-sheet
          >
            <div className="mx-auto mb-3 h-1 w-9 shrink-0 rounded-full" data-chat-hold-grab />

            <div className="mb-3 flex items-center gap-3 pl-1">
              {preview?.image && <img alt="" src={preview.image} className="h-11 w-11 shrink-0 rounded-xl object-cover" />}
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold" dir="auto">{preview?.sender || t('chatHold.title', 'Message options')}</div>
                <div className="truncate text-sm opacity-75" dir="auto">{preview?.text?.trim() || t('copy.d357175cfe89', 'Media')}</div>
              </div>
              <button type="button" className="grid h-11 w-11 place-items-center" aria-label={t('common.close', 'Close')} onClick={close}><X size={19} /></button>
            </div>
            {quick && onReact && (
              moreOpen ? (
                <div className="-mx-1.5 mb-1 overflow-hidden rounded-2xl">
                  <EmojiPanel selected={[...mine]} onSelect={(emoji) => pick(emoji)} />
                </div>
              ) : (
                <div className="flex items-center justify-between gap-1 border-b pb-3.5" data-chat-hold-divider>
                  <div className={allowMore ? 'flex min-w-0 flex-1 items-center gap-2 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden' : 'contents'}>
                  {quick.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => pick(emoji)}
                      aria-pressed={mine.includes(emoji)}
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[24px] leading-none transition-transform active:scale-90"
                      data-chat-hold-chip={mine.includes(emoji) ? 'on' : ''}
                    >
                      {emoji}
                    </button>
                  ))}
                  </div>
                  {allowMore && <button
                    type="button"
                    onClick={() => setMoreOpen(true)}
                    aria-label={t('emojiPicker.moreReactions')}
                    className="ml-1 grid h-11 w-11 shrink-0 place-items-center rounded-full transition-transform active:scale-90"
                    data-chat-hold-chip
                  >
                    <Plus className="h-5 w-5" />
                  </button>}
                </div>
              )
            )}

            {reactors && reactorTotal > 0 && !moreOpen && (
              <button
                type="button"
                onClick={() => { setWho(reactors); close(); }}
                data-chat-hold-reactors
                className={cn('flex w-full items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-left text-[14px] font-semibold transition-transform active:scale-[0.98]', quickReactions && onReact ? 'mt-3.5' : 'mt-1')}
              >
                <span className="flex shrink-0 items-center gap-0.5">
                  {reactionEntries(reactors.reactions).slice(0, 3).map(([emoji]) => (
                    <InlineEmoji key={emoji} value={emoji} className="h-[18px] m-0" />
                  ))}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {t('msgMenu.reactions', { count: reactorTotal, defaultValue: reactorTotal === 1 ? '1 reaction' : '{{count}} reactions' })}
                </span>
                <ReactorFaces source={reactors} size={22} />
                <ChevronRight className="h-4 w-4 shrink-0 opacity-50" />
              </button>
            )}

            {reply && !moreOpen && (
              <div className="mt-3 flex gap-2">
                <button type="button" role="menuitem" data-chat-hold-tile="prime"
                  className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl font-semibold [&>svg]:h-5 [&>svg]:w-5"
                  onClick={() => { reply.onSelect(); close(); }}>{reply.icon}{reply.label}</button>
                {others.length > 0 && <button type="button" aria-expanded={expanded} aria-label={t('postStage.more', 'More')}
                  className="grid h-12 w-12 place-items-center rounded-2xl" data-chat-hold-tile=""
                  onClick={() => setExpanded(!expanded)}><MoreHorizontal /></button>}
              </div>
            )}
            {(!reply || expanded) && <>
            {meta && !moreOpen && <p className="px-2 pt-2 text-xs opacity-70">{meta}</p>}

            {mainActions.length > 0 && !moreOpen && (
              <div
                className={cn('gap-2', showAllActions ? 'flex flex-wrap' : scrollActions ? 'flex overflow-x-auto overscroll-x-contain' : 'grid', reactors && reactorTotal > 0 ? 'pt-2' : quickReactions && onReact ? 'pt-3.5' : 'pt-1')}
                style={showAllActions || scrollActions ? undefined : { gridTemplateColumns: `repeat(${columns(mainActions.length)}, minmax(0, 1fr))` }}
              >
                {mainActions.map((a) => (
                  <button
                    key={a.key}
                    type="button"
                    role="menuitem"
                    // Act first, inside the tap, so Reply can still raise the
                    // keyboard (phones only open it from a user gesture).
                    onClick={() => { a.onSelect(); close(); }}
                    className={cn(
                      'flex flex-col items-center gap-1.5 rounded-2xl pb-2.5 pt-3 text-[12px] font-bold transition-transform active:scale-95',
                      scrollActions ? 'min-w-[68px] shrink-0 px-2' : 'min-w-0 px-1',
                      showAllActions && 'grow justify-center',
                      showAllActions && (mainActions.length === 4 ? 'basis-[45%]' : 'basis-[30%]'),
                    )}
                    data-chat-hold-tile={a.prime ? 'prime' : a.destructive ? 'danger' : ''}
                  >
                    <span className="grid h-5 w-5 place-items-center [&>svg]:h-5 [&>svg]:w-5">{a.icon}</span>
                    <span className={cn('w-full text-center', showAllActions ? 'break-words' : 'truncate')}>{a.label}</span>
                  </button>
                ))}
              </div>
            )}
            {sideActions.length > 0 && !moreOpen && (
              <div className="grid grid-cols-2 gap-2 pt-2">
                {sideActions.map((a) => (
                  <button
                    key={a.key}
                    type="button"
                    role="menuitem"
                    onClick={() => { a.onSelect(); close(); }}
                    className="flex h-11 min-w-0 items-center justify-center gap-2 rounded-2xl px-3 text-[13px] font-semibold transition-transform active:scale-95"
                    data-chat-hold-tile={a.destructive ? 'danger' : ''}
                  >
                    <span className="grid h-4 w-4 shrink-0 place-items-center [&>svg]:h-4 [&>svg]:w-4">{a.icon}</span>
                    <span className="truncate">{a.label}</span>
                  </button>
                ))}
              </div>
            )}
            </>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )}</>);
}
