import { useState } from 'react';
import { Globe } from 'lucide-react';
import { outsideImage } from '@/lib/outside-image';
import { getLinkPreviewFavicon, type LinkPreviewData } from '@/lib/api/link-preview';

/**
 * An outside link under a post that already shows a video or photo: a small
 * picture with the title and site beside it, so the link never competes with
 * the post's own media. Same height while the preview is still being read.
 */
export function SmallLinkRow({ preview, title, site }: { preview?: LinkPreviewData; title?: string; site?: string }) {
  const [failed, setFailed] = useState<string[]>([]);
  const picture = preview?.image && !failed.includes(preview.image) ? preview.image : null;
  const favicon = preview ? getLinkPreviewFavicon(preview.url) : null;
  const icon = !picture && favicon && !failed.includes(favicon) ? favicon : null;
  return (
    <div data-small-link-row className="flex h-11 items-center gap-2.5">
      <div className="flex h-11 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white/[0.06]">
        {picture ? (
          <img src={outsideImage(picture)} alt="" className="h-full w-full object-cover" loading="lazy" onError={() => setFailed((list) => [...list, picture])} />
        ) : icon ? (
          <img src={icon} alt="" className="h-6 w-6 object-contain" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed((list) => [...list, icon])} />
        ) : preview ? (
          <Globe className="h-5 w-5 text-white/50" />
        ) : null}
      </div>
      {preview && (
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium leading-5 text-white">{title || site}</p>
          {title && site && title !== site ? <p className="truncate text-xs leading-4 text-white/60">{site}</p> : null}
        </div>
      )}
    </div>
  );
}
