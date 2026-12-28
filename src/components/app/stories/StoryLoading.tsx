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

/** `now` leaves out the short wait before it shows, for a page that has had it on the screen already. */
export function StoryLoading({ face, now }: { face: string | null; now?: boolean }) {
  return (
    <div data-sv-loading data-now={now || undefined} aria-hidden="true">
      {face && <img src={face} alt="" draggable={false} />}
    </div>
  );
}

/** `plain` is someone's year: black, as index.html already drew it (src/build/page-list.ts). */
export function StoryOpening({ entry, item, plain, onClose }: { entry: ShelfEntry | undefined; item: number; plain?: boolean; onClose: () => void }) {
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
          {face && !plain && <img data-sv-face src={face} alt="" draggable={false} />}
          <StoryLoading face={face} now={plain} />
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
