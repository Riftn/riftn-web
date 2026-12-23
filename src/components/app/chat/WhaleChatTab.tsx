/**
 * Riftn Whales beside Public Chat. Every signed-in account gets a fluke
 * button with the whale count in the Public Chat header. It opens the whale
 * chat as a second tab in the same pane: no route change, and both chats stay
 * mounted so flicking between them is instant. Members (every 10M+ holder is
 * added automatically) get the chat; everyone else sees it is 10M+ only.
 */

import { useCallback, useEffect, useRef, useState, type ReactNode, type TouchEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { X as XIcon } from 'lucide-react';
import { CommunityChat } from '@/components/app/communities/CommunityChat';
import { useCommunity, useIsCommunityMember, isMembershipLoading } from '@/hooks/use-communities';
import { isEffectivelyActive } from '@/hooks/use-community-admin';
import { WHALES_COMMUNITY_ID } from '@/lib/whale-chat';
import { useAuth } from '@/contexts/AuthContext';
import '@/styles/chat-tabs.css';
import { formatCount } from '@/lib/format-count';

/** RIFTN-style fluke: each lobe one straight edge + one curved, split stalk,
 *  over one water bar cut like the bar in our mark (two opposite corners round). */
const FLUKE_LOBE = 'M1.2 3.4 11.6 9V18.9H9.4C9.6 15.6 8.7 13.4 6.2 12.5 3 11.4 1.2 8.2 1.2 3.4Z';
const FLUKE_WATER = 'M2.8 18.9H22V20.2A.8.8 0 0 1 21.2 21H2V19.7A.8.8 0 0 1 2.8 18.9Z';
export function FlukeIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={`shrink-0 ${className ?? ''}`}>
      <path d={FLUKE_LOBE} />
      <path d={FLUKE_LOBE} transform="matrix(-1 0 0 1 24 0)" />
      <path d={FLUKE_WATER} />
    </svg>
  );
}

export type WhaleTab = 'public' | 'whales';
const OPEN_KEY = 'riftn:whale-chat-tab';

function readOpen(): boolean {
  try { return localStorage.getItem(OPEN_KEY) === '1'; } catch { return false; }
}
function writeOpen(open: boolean) {
  try { localStorage.setItem(OPEN_KEY, open ? '1' : '0'); } catch { /* private mode */ }
}

/** Whether the signed-in wallet is in Riftn Whales, plus the tab state. */
export function useWhaleChat() {
  const membershipQuery = useIsCommunityMember(WHALES_COMMUNITY_ID);
  const isMember = isEffectivelyActive(membershipQuery.data);
  const { isAuthenticated } = useAuth();
  const community = useCommunity(isAuthenticated ? WHALES_COMMUNITY_ID : undefined).data ?? null;
  const [open, setOpen] = useState(readOpen);
  const [tab, setTab] = useState<WhaleTab>('public');
  const available = isAuthenticated && !!community;
  const show = available && open;

  const openWhales = useCallback(() => { setOpen(true); writeOpen(true); setTab('whales'); }, []);
  const close = useCallback(() => { setOpen(false); writeOpen(false); setTab('public'); }, []);
  const toggleFromButton = useCallback(() => {
    if (show && tab === 'whales') setTab('public');
    else openWhales();
  }, [show, tab, openWhales]);

  return {
    available,
    show,
    tab: show ? tab : 'public' as WhaleTab,
    setTab,
    openWhales,
    toggleFromButton,
    close,
    community,
    membershipQuery,
    isMember,
  };
}
export type WhaleChat = ReturnType<typeof useWhaleChat>;

/** Header button: the fluke. Lit while the whale tab is showing. */
export function WhaleChatButton({ whale }: { whale: WhaleChat }) {
  const { t } = useTranslation();
  if (!whale.available) return null;
  // Everyone in Riftn Whales: every account holding 10M+ is added automatically.
  const count = whale.community?.member_count ?? 0;
  const label = `${whale.community?.name ?? ''}, ${t('communities.chat.paneMembers', { defaultValue: '{{formattedCount}} members', count, formattedCount: formatCount(count) })}`;
  const on = whale.tab === 'whales';
  return (
    <button
      type="button"
      data-whale-chat-button
      aria-label={label}
      title={label}
      aria-pressed={on}
      onClick={whale.toggleFromButton}
      className={`inline-flex h-8 min-w-8 shrink-0 items-center justify-center gap-1.5 rounded-lg px-1.5 transition-colors ${on ? 'text-white' : 'text-zinc-400 hover:text-white'}`}
    >
      <FlukeIcon className="h-[18px] w-[18px]" />
      {count > 0 && <span data-whale-chat-count className="text-sm font-semibold tabular-nums">{formatCount(count)}</span>}
    </button>
  );
}

/** Public Chat | Whales ×, same tab look as the Chat list tabs. */
export function WhaleChatTabs({ whale }: { whale: WhaleChat }) {
  const { t } = useTranslation();
  if (!whale.show) return null;
  return (
    <div data-chat-tabs data-whale-chat-tabs role="tablist" className="flex h-11 shrink-0 items-center gap-1 border-b border-white/[0.07] px-3">
      <button type="button" role="tab" data-chat-tab aria-selected={whale.tab === 'public'} onClick={() => whale.setTab('public')}>
        {t('publicChat.title')}
      </button>
      <span data-chat-tab aria-selected={whale.tab === 'whales'} className="!pr-1.5">
        <button type="button" role="tab" aria-selected={whale.tab === 'whales'} onClick={() => whale.setTab('whales')}
          className="inline-flex items-center gap-1.5">
          <FlukeIcon className="h-4 w-4" />
          {whale.community?.name}
        </button>
        <button type="button" data-whale-chat-close onClick={whale.close}
          aria-label={t('common.close', 'Close')}
          className="ml-0.5 inline-flex h-6 w-6 items-center justify-center rounded-md opacity-60 hover:opacity-100">
          <XIcon className="h-3.5 w-3.5" />
        </button>
      </span>
    </div>
  );
}

/**
 * Wraps both chats. Keeps each mounted once seen and hides the other, and a
 * sideways flick switches tabs (left = Whales, right = Public Chat).
 */
export function WhaleChatPanes({ whale, children }: { whale: WhaleChat; children: ReactNode }) {
  const [seen, setSeen] = useState(false);
  useEffect(() => { if (whale.tab === 'whales') setSeen(true); }, [whale.tab]);
  const start = useRef<{ x: number; y: number } | null>(null);

  const onTouchStart = (e: TouchEvent) => {
    if (!whale.show || e.touches.length !== 1) { start.current = null; return; }
    start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchEnd = (e: TouchEvent) => {
    const s = start.current;
    start.current = null;
    if (!s || !whale.show) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - s.x;
    const dy = t.clientY - s.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    whale.setTab(dx < 0 ? 'whales' : 'public');
  };

  const whalesOn = whale.tab === 'whales';
  return (
    <>
      <div data-whale-pane="public" className={whalesOn ? 'hidden' : 'contents'}
        onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {children}
      </div>
      {whale.show && whale.community && (seen || whalesOn) && (
        <div data-whale-pane="whales" className={whalesOn ? 'relative flex min-h-0 flex-1 flex-col whale-pane-in' : 'hidden'}
          onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          {!whale.isMember ? (
            isMembershipLoading(whale.membershipQuery) ? null : <WhaleLocked whale={whale} />
          ) : (
          <CommunityChat
            fill
            active={whalesOn}
            communityId={whale.community.id}
            community={whale.community}
            membership={whale.membershipQuery.data ?? null}
            isMember={whale.isMember}
            membershipLoading={isMembershipLoading(whale.membershipQuery)}
          />
          )}
        </div>
      )}
    </>
  );
}

/** What someone under 10M sees on the Whales tab: who it is for and how big it is. */
/**
 * Stand-in rows drawn behind the lock. They are shapes, not text: no whale
 * message is ever fetched for a non-member (the database refuses it), so
 * there is nothing in the page to un-blur.
 */
const DECOY_ROWS = [
  [38, 72], [22, 54, 30], [46, 64], [30, 80, 42], [26, 48], [40, 70, 56],
  [34, 60], [20, 76], [44, 52, 36], [28, 66], [36, 58], [24, 74, 40],
] as const;

function WhaleDecoyChat() {
  return (
    <div aria-hidden="true" data-whale-decoy
      className="pointer-events-none absolute inset-0 select-none overflow-hidden px-4 py-3 blur-[6px]">
      {DECOY_ROWS.map((row, i) => (
        <div key={i} className="mb-4 flex gap-3">
          <span className="mt-0.5 h-8 w-8 shrink-0 rounded-full bg-white/[0.14]" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="h-3 rounded-full bg-white/30" style={{ width: `${row[0] * 2}px` }} />
            {row.slice(1).map((w, j) => (
              <span key={j} className="h-3 rounded-full bg-white/[0.16]" style={{ width: `${w}%` }} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function WhaleLocked({ whale }: { whale: WhaleChat }) {
  const { t } = useTranslation();
  const count = whale.community?.member_count ?? 0;
  return (
    <div data-whale-locked className="relative flex flex-1 flex-col items-center justify-center overflow-hidden px-6 text-center">
      <WhaleDecoyChat />
      <div className="relative flex flex-col items-center gap-3 rounded-3xl border border-white/[0.1] bg-black/60 px-8 py-7 backdrop-blur-md">
        <FlukeIcon className="h-14 w-14 text-white" />
        <p className="text-lg font-bold text-white">{whale.community?.name}</p>
        <p className="text-sm text-zinc-400 tabular-nums">
          {t('communities.chat.paneMembers', { defaultValue: '{{formattedCount}} members', count, formattedCount: formatCount(count) })}
        </p>
        <p data-holder-gate className="inline-flex items-center rounded-full border border-white/[0.1] bg-white/[0.05] px-3 py-1 text-xs text-zinc-300">
          {t('communities.holderGate.chip', { defaultValue: 'Holders only · {{amount}}+', amount: '10M' })}
        </p>
      </div>
    </div>
  );
}
