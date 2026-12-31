/**
 * The file a post hands out, as it is written: the file with its price, and
 * under it the picture that shows big on the post. The cover is simply the
 * post's first photo, so everything that shows photos shows it too.
 */
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import Images from '@/components/ui/cut-icons/images';
import X from '@/components/ui/cut-icons/close';
import { DhbCoin } from '@/components/app/DhbAmount';
import { FileFace } from '@/components/app/post-file/FileFace';
import { cleanFilePrice, type PostFileDraft } from '@/lib/api/dehub/post-files';
import { generateFilterCSS } from '@/lib/filters';
import type { MediaFile } from '../types';

interface Props {
  file: PostFileDraft;
  onChange: (file: PostFileDraft | null) => void;
  media: MediaFile[];
  onAddImages: (files: File[]) => void;
  onReplaceImage: (index: number, file: File) => void;
  onRemoveMedia: (index: number) => void;
}

export function PostFileEditor({ file, onChange, media, onAddImages, onReplaceImage, onRemoveMedia }: Props) {
  const { t } = useTranslation();
  const picker = useRef<HTMLInputElement>(null);
  const price = useRef<HTMLInputElement>(null);
  // Straight to the price once a file lands: it is the one thing left to say.
  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (seen.current === file.fileId) return;
    seen.current = file.fileId;
    if (!file.price) price.current?.focus({ preventScroll: true });
  }, [file.fileId, file.price]);

  const label = t('postFile.priceLabel', { defaultValue: 'Price in tokens. Empty is free.' });
  return (
    <div className="mt-3 space-y-3" data-post-file-editor>
      <div className="flex min-h-[64px] items-center gap-3 rounded-xl p-3" style={{ boxShadow: 'inset 0 0 0 1px var(--kit-hairline)' }}>
        <FileFace name={file.name} size={file.size} kind={file.kind} />
        <label className="flex h-11 shrink-0 cursor-text items-center gap-1.5 rounded-[10px] px-3" style={{ background: 'var(--kit-chip-bg)', boxShadow: 'inset 0 0 0 1px var(--kit-hairline)' }} title={label}>
          <input
            ref={price}
            inputMode="numeric"
            autoComplete="off"
            value={file.price}
            onChange={(e) => onChange({ ...file, price: cleanFilePrice(e.target.value) })}
            placeholder={t('postFile.free', { defaultValue: 'Free' })}
            aria-label={label}
            data-post-file-price
            className="bg-transparent text-right text-[16px] font-semibold tabular-nums text-white outline-none placeholder:font-medium placeholder:text-white/60"
            style={{ width: `${Math.max(4, file.price.length + 1)}ch` }}
          />
          <DhbCoin className="!h-4 !w-4 !align-middle" />
        </label>
        <button type="button" onClick={() => onChange(null)} aria-label={t('postFile.remove', { defaultValue: 'Remove the file' })} className="-mr-2 flex h-11 w-9 shrink-0 items-center justify-center text-white/70 [@media(hover:hover)]:hover:text-white">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="flex gap-2 overflow-x-auto scrollbar-none" data-vaul-no-drag data-post-file-cover>
        {media.map((m, i) => (
          <div key={m.preview} data-keep-dark className="relative h-20 w-28 shrink-0 overflow-hidden rounded-xl bg-black">
            <img src={m.preview} alt={m.description || ''} className="h-full w-full object-cover" style={{ filter: m.filterSettings ? generateFilterCSS(m.filterSettings) : undefined }} />
            {i === 0 && <span data-on-media="" className="absolute bottom-1.5 left-1.5 rounded-lg px-2 py-0.5 text-[12px] font-semibold" style={{ background: 'rgba(0,0,0,.72)', color: '#fff' }}>{t('createPage.cover.title', { defaultValue: 'Cover' })}</span>}
            <button type="button" data-media-icon onClick={() => onRemoveMedia(i)} aria-label={t('createPage.photos.remove', { defaultValue: 'Remove this photo' })} className="absolute right-0 top-0 flex h-9 w-9 items-center justify-center text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.7)]">
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
        <button type="button" onClick={() => picker.current?.click()} className="relative flex h-20 min-w-28 shrink-0 flex-col items-center justify-center gap-1 rounded-xl px-3 text-[13px] font-semibold text-white/75 transition-colors [@media(hover:hover)]:hover:text-white">
          <span aria-hidden className="pointer-events-none absolute inset-0 rounded-xl border-[1.5px] border-dashed" style={{ borderColor: 'color-mix(in srgb, currentColor 40%, transparent)' }} />
          <Images className="h-6 w-6" />
          {media.length ? t('articles.changeCover', 'Change cover') : t('postFile.addCover', { defaultValue: 'Add a cover' })}
        </button>
        <input
          ref={picker}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const picked = e.target.files?.[0];
            e.target.value = '';
            if (!picked) return;
            if (media.length) onReplaceImage(0, picked);
            else onAddImages([picked]);
          }}
        />
      </div>
    </div>
  );
}
