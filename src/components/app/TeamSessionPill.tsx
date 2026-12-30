/**
 * While a team member is helping run someone's account, a small glass pill
 * says whose account this is and takes them back to their own in one tap.
 * Lazily mounted by AppLayout only when a team session is live.
 */
import { useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import TeamIcon from '@/components/ui/cut-icons/team';
import { AuthContext } from '@/contexts/AuthContext';
import { useKeyboardOpen, useVisualViewportBox } from '@/hooks/use-keyboard-open';
import { switchBackFromTeam, useLiveTeamSession } from '@/lib/team-session';

export default function TeamSessionPill() {
  const { t } = useTranslation();
  const auth = useContext(AuthContext);
  const navigate = useNavigate();
  const session = useLiveTeamSession();
  const keyboardOpen = useKeyboardOpen(!!session);
  const { height, offsetTop } = useVisualViewportBox(keyboardOpen, { keepPageScroll: true });
  const [busy, setBusy] = useState(false);
  if (!session) return null;
  const owner = session.ownerUsername || auth?.user?.username || '';

  // Safari pans the visible area over a full-height layout viewport.
  // Keep the usual composer clearance where the visible height allows it.
  const gap = height == null ? 0 : Math.min(84, Math.max(8, height - 56));
  const bottom = height == null ? undefined : `calc(100% - ${offsetTop + height}px + ${gap}px)`;

  const back = async () => {
    if (busy || !auth?.switchToProfile) return;
    setBusy(true);
    try {
      const ok = await switchBackFromTeam(auth.switchToProfile);
      if (!ok) auth.openLoginModal?.({ intent: 'add-profile' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-team-session-pill
      style={{ bottom }}
      data-glass-menu
      className="fixed left-1/2 z-[60] flex -translate-x-1/2 items-center gap-2 rounded-xl py-1.5 pl-3 pr-1.5 text-[13px] text-white bottom-[calc(env(safe-area-inset-bottom)+84px)] lg:bottom-6"
    >
      <TeamIcon className="h-4 w-4 flex-none text-zinc-300" />
      <button type="button" onClick={() => navigate('/app/settings?tab=team')} className="max-w-[46vw] truncate text-left font-medium">
        {t('teamAccess.pill', 'Helping run @{{owner}}', { owner })}
      </button>
      <button
        type="button"
        onClick={() => void back()}
        disabled={busy}
        className="h-8 flex-none rounded-lg bg-white/[0.10] px-2.5 font-semibold text-white transition-colors disabled:opacity-45 [@media(hover:hover)]:hover:bg-white/[0.16]"
      >
        {t('teamAccess.switchBack', 'Switch back')}
      </button>
    </div>
  );
}
