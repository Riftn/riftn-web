/**
 * Asks where something shared from another app should go. Mounted only while
 * the address carries ?sharedIn (see lib/shared-in).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ShareToDmModal, type SharePick } from '@/components/app/modals/ShareToDmModal';
import { useAuth } from '@/contexts/AuthContext';
import { useGlobalDropZone } from '@/hooks/use-global-drop-zone';
import {
  dmShareKey, forgetSharedIn, groupShareKey, handOverShare, PUBLIC_SHARE_KEY, readSharedIn, SHARED_IN_PARAM, type SharedIn,
} from '@/lib/shared-in';

export default function SharedInHost() {
  const { t } = useTranslation();
  const { isAuthenticated, isLoading, openLoginModal } = useAuth();
  const { openPostModal, openPostModalWithFiles } = useGlobalDropZone();
  const navigate = useNavigate();
  const location = useLocation();
  const [share, setShare] = useState<SharedIn | null>(null);

  const leave = useCallback((to?: string, state?: object) => {
    void forgetSharedIn();
    const rest = new URLSearchParams(location.search);
    rest.delete(SHARED_IN_PARAM);
    const search = rest.toString();
    navigate(to ?? `${location.pathname}${search ? `?${search}` : ''}`, { replace: true, state });
  }, [location.pathname, location.search, navigate]);
  const leaveRef = useRef(leave);
  leaveRef.current = leave;

  useEffect(() => {
    let live = true;
    void readSharedIn().then((found) => {
      if (!live) return;
      if (found) { setShare(found); return; }
      toast.error(t('shareIn.failed', { defaultValue: "Couldn't open what you shared. Try again." }));
      leaveRef.current();
    });
    return () => { live = false; };
    // Read once per visit to ?sharedIn; the words are fixed by then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const asked = useRef(false);
  useEffect(() => {
    if (!share || isLoading || isAuthenticated || asked.current) return;
    asked.current = true;
    toast.info(t('shareIn.signInFirst', { defaultValue: 'Sign in to Riftn and what you shared will be waiting' }));
    openLoginModal();
  }, [share, isLoading, isAuthenticated, openLoginModal, t]);

  if (!share || !isAuthenticated) return null;

  const pick = (to: SharePick) => {
    if (to.to === 'post') {
      leave();
      const list = new DataTransfer();
      share.files.forEach((file) => list.items.add(file));
      if (share.files.length) openPostModalWithFiles(list.files, share.text || undefined);
      else openPostModal(share.text);
    } else if (to.to === 'public') {
      handOverShare(PUBLIC_SHARE_KEY, share);
      leave('/app/messages?chat=public');
    } else if (to.to === 'group') {
      handOverShare(groupShareKey(to.id), share);
      leave(`/app/communities/${encodeURIComponent(to.slug)}?tab=chat`);
    } else {
      handOverShare(dmShareKey(to.address), share);
      leave('/app/messages', { openDmWith: to.address, username: to.username });
    }
  };

  return <ShareToDmModal open onOpenChange={(open) => { if (!open) leave(); }} incoming={share} onPick={pick} />;
}
