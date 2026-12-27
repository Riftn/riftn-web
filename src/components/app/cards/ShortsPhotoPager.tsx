import { useRef, useState } from 'react';
import { ChevronLeft } from "lucide-react";
import ChevronRight from "@/components/ui/cut-icons/next";

import { useTranslation } from 'react-i18next';
import { galleryIndex, rememberGalleryIndex } from '@/lib/media-presentation';

/** The soundtrack belongs to the enclosing slide, never to an individual photo. */
export function ShortsPhotoPager({ images, galleryKey = '' }: { images: string[]; galleryKey?: string }) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(() => Math.min(galleryIndex(galleryKey), images.length - 1));
  const start = useRef<{ x: number; y: number } | null>(null);
  const wheel = useRef(0);
  const step = (delta: number) => setIndex(value => {
    const next = Math.max(0, Math.min(images.length - 1, value + delta));
    if (galleryKey) rememberGalleryIndex(galleryKey, next);
    return next;
  });
  return <div className={`absolute inset-0 z-[3] overflow-hidden${images.length > 1 ? ' touch-none' : ''}`} data-shorts-photos
    data-swipe-prev={index > 0 || undefined} data-swipe-next={index < images.length - 1 || undefined}
    tabIndex={images.length > 1 ? 0 : undefined} aria-label={t('feed.images')}
    onKeyDown={event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault(); event.stopPropagation(); step(event.key === 'ArrowRight' ? 1 : -1);
    }}
    onPointerDown={event => { start.current = { x: event.clientX, y: event.clientY }; }}
    onPointerUp={event => {
      const origin = start.current;
      start.current = null;
      if (!origin) return;
      const x = event.clientX - origin.x, y = event.clientY - origin.y;
      if (Math.abs(x) > 45 && Math.abs(x) > Math.abs(y) * 1.25) step(x < 0 ? 1 : -1);
    }}
    onPointerCancel={() => { start.current = null; }}
    onWheel={event => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      const now = event.timeStamp;
      if (now - wheel.current > 250 && Math.abs(event.deltaX) > 8) step(event.deltaX > 0 ? 1 : -1);
      wheel.current = now;
    }}>
    <div className="flex h-full transition-transform duration-200 motion-reduce:transition-none"
      style={{ transform: `translateX(-${index * 100}%)` }}>
      {/* Every photo shows whole, never cropped: its own blurred copy fills
          the slide around it, whatever its shape. */}
      {images.map((url, photo) => <div key={`${photo}-${url}`} className="relative h-full w-full flex-none overflow-hidden" data-keep-dark>
        <img src={url} alt="" aria-hidden draggable={false} data-image-backdrop loading={Math.abs(photo - index) <= 1 ? 'eager' : 'lazy'}
          className="pointer-events-none absolute inset-0 h-full w-full scale-125 select-none object-cover opacity-60 blur-[40px]" />
        <img src={url} alt={`${t('feed.images')} ${photo + 1} / ${images.length}`}
          aria-hidden={photo !== index} draggable={false} loading={Math.abs(photo - index) <= 1 ? 'eager' : 'lazy'}
          data-photo-fit="contain"
          className="relative h-full w-full select-none object-contain" />
      </div>)}
    </div>
    {images.length > 1 && <>
      <span aria-live="polite" data-shorts-photo-count className="absolute top-20 right-4 rounded-full bg-black/60 px-3 py-1 text-sm text-white">{index + 1} / {images.length}</span>
      {[{ delta: -1, Icon: ChevronLeft, label: t('dex.previous') }, { delta: 1, Icon: ChevronRight, label: t('dex.next') }].map(({ delta, Icon, label }) =>
        <button key={delta} type="button" aria-label={label} disabled={delta < 0 ? index === 0 : index === images.length - 1}
          onPointerDown={event => event.stopPropagation()} onTouchEnd={event => event.stopPropagation()}
          onClick={event => { event.stopPropagation(); step(delta); }}
          className={`absolute top-1/2 ${delta < 0 ? 'left-2' : 'right-2'} flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-white disabled:invisible`}>
          <Icon className="h-5 w-5" />
        </button>)}
    </>}
  </div>;
}
