/**
 * What a Story shows until its picture is in: whose it is, with the row's own
 * ring going round. StoryOpening is the whole page of it, up from the moment of
 * the tap while the viewer's code is still on its way.
 */
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import Close from '@/components/ui/cut-icons/close';
import type { ShelfEntry } from '@/lib/api/dehub/stories';
import { buildAvatarCdnFallbackUrl, buildAvatarUrl, deviceWidth } from '@/lib/media-url';
import { nameOf, startIndex } from './story-utils';

/** The face at the size the row already downloaded. */
export function rowFace(entry: ShelfEntry, item: number): string | null {
  const house = entry.items[item]?.activity?.house;
  const { address, avatarImageUrl } = entry.author;
  if (house) return house.face;
  return avatarImageUrl ? buildAvatarUrl(address, avatarImageUrl, deviceWidth(52)) : buildAvatarCdnFallbackUrl(address, undefined);
}

export function StoryLoading({ face }: { face: string | null }) {
  return (
    <div data-sv-loading aria-hidden="true">
      {face && <img src={face} alt="" draggable={false} />}
    </div>
  );
}

export function StoryOpening({ entry, item, onClose }: { entry: ShelfEntry | undefined; item: number; onClose: () => void }) {
  const { t } = useTranslation();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  if (!entry) return null;
  const face = rowFace(entry, item >= 0 ? item : startIndex(entry));
  return createPortal(
    <div data-stories data-story-viewer data-keep-dark role="dialog" aria-modal="true" aria-busy="true" aria-label={nameOf(entry.author)}>
      <div data-sv-page>
        <div data-sv-media-frame>
          {face && <img data-sv-face src={face} alt="" draggable={false} />}
          <StoryLoading face={face} />
        </div>
        <div data-sv-head>
          <button type="button" data-sv-icon className="ms-auto" onClick={onClose} aria-label={t('common.close', { defaultValue: 'Close' })}>
            <Close className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
