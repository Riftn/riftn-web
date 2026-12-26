import type { CSSProperties } from 'react';

const NAME_W = ['38%', '27%', '46%', '31%'];
const LINE_W = ['64%', '78%', '52%', '70%'];

/**
 * Chat list placeholder rows. They use the real row's own hooks
 * ([data-chat-list-row], [data-chat-row-avatar], a <p> preview) so each
 * theme sizes, pads and frames them exactly like a loaded chat, and the
 * name and preview bars sit on the real text lines (an invisible character
 * gives each line its real height). The wrapper is `display: contents`, so
 * the rows sit straight in the list and pick up its gaps (desktop cards).
 * Still, quiet blocks: no pulse ([data-inbox-skeleton] in skeleton.css).
 */
export function InboxRows({ count = 6 }: { count?: number }) {
  return (
    <div aria-hidden="true" data-inbox-skeleton className="contents pointer-events-none">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} data-chat-list-row className="flex w-full items-center gap-3 p-4 text-left">
          <span data-chat-row-avatar className="theme-skeleton block w-12 h-12 shrink-0 rounded-avatar" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center">
              <span className="w-0 font-semibold text-transparent">&#8203;</span>
              <span className="theme-skeleton block h-3.5 rounded-md" style={{ width: NAME_W[i % NAME_W.length] }} />
              <span className="theme-skeleton ml-auto block h-2.5 w-7 shrink-0 rounded" />
            </div>
            <p className="truncate text-sm text-transparent">
              &#8203;<span className="theme-skeleton inline-block h-3 rounded align-middle" style={{ width: LINE_W[i % LINE_W.length] }} />
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

export function ThreadLoading() {
  return (
    <div aria-hidden="true" className="flex min-h-0 flex-1 flex-col justify-end gap-3 overflow-hidden p-4">
      {['52%', '35%', '65%', '45%', '30%'].map((width, i) => (
        <div key={width} style={{ width }} className={`theme-skeleton max-w-sm shrink-0 rounded-[20px] ${i === 2 ? 'h-16' : 'h-10'} ${i % 2 ? 'self-end rounded-br' : 'self-start rounded-bl'}`} />
      ))}
    </div>
  );
}

/**
 * Lines of a room while they load: Public Chat, a live, a stage, a group.
 * Drawn with the boot page's own classes (.bskel-lines, index.html) and
 * stacked from the newest line up, so the HTML, the page's code and the
 * history all wait on one still picture. `size` is the room's own row.
 */
export function ChatLinesLoading({ size, count = 12, className = '', style }: { size?: 'room' | 'side' | 'live'; count?: number; className?: string; style?: CSSProperties }) {
  return (
    <div aria-hidden="true" data-chat-lines-loading data-size={size} style={style} className={`bskel-lines ${className}`}>
      {Array.from({ length: count }, (_, i) => <i key={i}><b /><s><b /><b /><b /><b /></s></i>)}
    </div>
  );
}

/** A whole room (top bar, lines, message box) before its code has arrived. */
export function ChatRoomLoading() {
  return (
    <div aria-hidden="true" className="bskel-thread">
      <div className="bskel-thread-top"><b /><s><b /><b /></s></div>
      <ChatLinesLoading />
      <div className="bskel-thread-box"><b /></div>
    </div>
  );
}

/** /chat opens on the public room: its link, or signed out on a computer. Same test as the boot script in index.html. */
export function opensPublicChat(): boolean {
  const params = new URLSearchParams(window.location.search);
  if (params.get('chat') === 'public') return true;
  if (params.has('chat') || params.has('with') || params.has('room')) return false;
  try {
    return window.matchMedia('(min-width: 1024px)').matches &&
      !localStorage.getItem('dehub_token') && !localStorage.getItem('dehub_refresh_token');
  } catch {
    return false;
  }
}
