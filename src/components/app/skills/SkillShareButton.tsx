import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Share from '@/components/ui/cut-icons/share';
import { useAuth } from '@/contexts/AuthContext';
import { dehubLinkFor } from '@/lib/dehub-links';

const PostModal = lazy(() => import('@/features/post').then(m => ({ default: m.PostModal })));

/** The composer with the skill's link in it. */
export function SkillShareComposer({ slug, onClose }: { slug: string; onClose: () => void }) {
  return (
    <Suspense fallback={null}>
      <PostModal isOpen onClose={onClose} initialText={dehubLinkFor.skill(slug)} />
    </Suspense>
  );
}

/** `onShare`: a sheet holding this button closes itself and shows the composer, so the two never stack. */
export function SkillShareButton({ slug, onShare, iconOnly }: { slug: string; onShare?: () => void; iconOnly?: boolean }) {
  const { t } = useTranslation();
  const { isAuthenticated, openLoginModal } = useAuth();
  const [open, setOpen] = useState(false);
  return (
    <div data-no-navigate onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
      <button
        type="button"
        className={iconOnly ? 'flex size-9 items-center justify-center text-white/70 hover:text-white' : 'flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-medium text-white/70 hover:text-white hover:bg-white/10 rounded-lg'}
        onClick={() => { if (!isAuthenticated) { openLoginModal(); return; } if (onShare) onShare(); else setOpen(true); }}
        aria-label={t('postOptions.share')}
      >
        <Share className={iconOnly ? 'size-4' : 'w-3.5 h-3.5'} />
        {!iconOnly && t('postOptions.share')}
      </button>
      {open && <SkillShareComposer slug={slug} onClose={() => setOpen(false)} />}
    </div>
  );
}
