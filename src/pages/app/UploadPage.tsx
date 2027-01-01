/**
 * /app/upload — the composer, as a URL.
 * =====================================
 * The composer is a modal opened from a button, which is fine everywhere there
 * is a button and useless everywhere there is not. Trenchstar's desk frames
 * three real Riftn pages — the feed, your profile, and this — and "make a
 * post" had no address to frame.
 *
 * So this page renders nothing of its own and opens the real composer on
 * mount. Nothing is duplicated: it is the same modal, the same form, the same
 * wallet and the same quota as the button in the sidebar, which is the whole
 * point of giving it a URL rather than building a second one.
 *
 * On Immersive desktop the composer fills this page instead of opening over it
 * (features/post/page), and ?type=photos, ?type=poll… opens it on that type.
 *
 * Closing it returns to where you came from, or the feed. A composer dismissed on a page that is only
 * a composer would otherwise leave an empty middle panel and no way back that
 * did not involve the browser's Back button.
 */

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { SEOHead } from '@/components/SEOHead';
import { useGlobalDropZone } from '@/hooks/use-global-drop-zone';

export default function UploadPage() {
  const { openPostModal, isPostModalOpen } = useGlobalDropZone();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { from: cameFrom, community } = (useLocation().state as { from?: string; community?: string } | null) ?? {};
  // Whether the modal has actually been up yet: on the first render it is
  // still closed, and treating that as "closed again" would bounce straight
  // back to the feed before the composer ever appeared.
  const [wasOpen, setWasOpen] = useState(false);

  useEffect(() => {
    openPostModal(undefined, community);
  }, [openPostModal, community]);

  useEffect(() => {
    if (isPostModalOpen) setWasOpen(true);
  }, [isPostModalOpen]);

  useEffect(() => {
    if (!wasOpen || isPostModalOpen) return;
    if (cameFrom) navigate(-1);
    else navigate('/app', { replace: true });
  }, [wasOpen, isPostModalOpen, navigate, cameFrom]);

  return (
    <SEOHead
      title={t('createPage.metaTitle', { defaultValue: 'Create a post' })}
      description={t('createPage.metaDescription', { defaultValue: 'Post photos, videos, Shorts, songs, polls, comics, articles and live streams on Riftn.' })}
      url="https://riftn.com/app/upload"
      image="https://riftn.com/og/creators.jpg"
    />
  );
}
