/**
 * Tells a creator when the community voted one of their posts off the Home
 * feed (dislikes outweighing likes). The server finds those posts every few
 * minutes and keeps one row per post (riftn-backend
 * src/decentralized-moderation/voted-off.service.ts); this shows each one
 * once, worded by how many times it has happened, then marks it seen. The
 * same notice lands in the bell. The app does the same in
 * components/VotedOffToast.tsx.
 */
import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import i18n from '@/i18n';
import { useAuth } from '@/contexts/AuthContext';
import { apiCall } from '@/lib/api/dehub';
import { clientNavigate } from '@/lib/client-navigate';
import { BUTTON_CLASSES } from '@/components/ui/toast-classes';
import { votedOffMessage, type VotedOffPending } from '@/lib/voted-off';

const BASE = '/api/decentralized-moderation/voted-off';
/** First look a little after sign-in, then every few minutes while open. */
const FIRST_CHECK_MS = 6_000;
const CHECK_EVERY_MS = 5 * 60_000;

async function markSeen(tokenIds: number[]) {
  await apiCall(`${BASE}/seen`, { method: 'POST', body: { tokenIds }, requiresAuth: true }).catch(() => {});
}

/** Exported for the state gallery. */
export function showVotedOffToast(item: VotedOffPending) {
  const id = `voted-off-${item.tokenId}`;
  toast.message(i18n.t('votedOff.title', 'Your post was voted off Home'), {
    id,
    duration: 30_000,
    closeButton: true,
    description: (
      <span className="flex flex-col gap-3">
        <span>{votedOffMessage(item.level)}</span>
        <span className="flex flex-col gap-2">
          {item.level !== 'third' && (
            <button
              type="button"
              className={BUTTON_CLASSES}
              onClick={() => {
                toast.dismiss(id);
                const prompt = i18n.t('votedOff.assistantPrompt', 'My post was voted off the home feed. How can I make better content?');
                clientNavigate(`/app/assistant#preset=chat&send=1&prompt=${encodeURIComponent(prompt)}`);
              }}
            >
              {i18n.t('votedOff.askAssistant', 'Ask my assistant')}
            </button>
          )}
          <button
            type="button"
            className={BUTTON_CLASSES}
            onClick={() => {
              toast.dismiss(id);
              clientNavigate(`/app/post/${item.tokenId}`);
            }}
          >
            {i18n.t('votedOff.seePost', 'See post')}
          </button>
        </span>
      </span>
    ),
  });
}

export default function VotedOffToast() {
  const { isAuthenticated } = useAuth();
  const busy = useRef(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    let stopped = false;
    const check = async () => {
      if (busy.current || stopped || document.hidden) return;
      busy.current = true;
      try {
        const res = await apiCall<{ result?: { pending?: VotedOffPending[] } }>(BASE, { requiresAuth: true });
        const pending = res?.result?.pending || [];
        if (!pending.length || stopped) return;
        // Several at once: the newest wording says it all, once.
        showVotedOffToast(pending[pending.length - 1]);
        await markSeen(pending.map((p) => p.tokenId));
      } catch {
        // Quiet: it tries again on the next check.
      } finally {
        busy.current = false;
      }
    };
    const first = window.setTimeout(check, FIRST_CHECK_MS);
    const timer = window.setInterval(check, CHECK_EVERY_MS);
    const onVisible = () => { if (!document.hidden) void check(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      window.clearTimeout(first);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [isAuthenticated]);

  return null;
}
