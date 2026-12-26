import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PostLiker } from '@/lib/api/dehub';
import { buildAvatarUrl } from '@/lib/media-url';
import { photoLikeBubbles } from '@/lib/photoLikeBubbles';
import './PhotoLikeBubbles.css';

export function PhotoLikeBubbles({ photoUrl, people }: { photoUrl: string; people: PostLiker[] }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const bubbles = photoLikeBubbles(people);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    document.addEventListener('visibilitychange', close);
    return () => document.removeEventListener('visibilitychange', close);
  }, [open]);

  if (!bubbles.length) return null;
  return (
    <div className="mb-3">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
        className="min-h-11 rounded-lg bg-white/10 px-4 text-sm font-medium text-white">
        {open ? t('reactionInfo.hidePreview', 'Hide preview') : t('reactionInfo.previewLikes', 'Preview large-badge likes')}
      </button>
      {open && (
        <div role="img" aria-label={bubbles.map(person => person.label).join(", ")} className="pointer-events-none relative mt-2 h-48 overflow-hidden rounded-xl">
          <img src={photoUrl} alt="" className="h-full w-full object-cover" onError={() => setOpen(false)} />
          {bubbles.map(({ address, avatar }, index) => (
            <img key={address} data-keep-white src={buildAvatarUrl(address, avatar)} alt=""
              className="photo-like-bubble absolute size-9 rounded-full border-2 border-white/90 object-cover shadow-md"
              style={{ left: 16 + index * 42, bottom: [20, 38, 14][index], animationDelay: index * 120 + 'ms' }}
              onError={event => { event.currentTarget.hidden = true; }} />
          ))}
        </div>
      )}
    </div>
  );
}
