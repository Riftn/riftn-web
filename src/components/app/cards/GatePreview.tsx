import { useState } from 'react';
import { cdnImageSrcSet } from '@/lib/media-url';

/** A missing or failed cover must leave the access panel intact. */
export function GatePreview({ src, className }: { src?: string; className?: string }) {
  const [failedSrc, setFailedSrc] = useState<string>();
  if (!src || src === '/placeholder.svg' || failedSrc === src) return <div aria-hidden="true" className={`bg-zinc-900 ${className || ''}`} />;
  return <>
    <img src={src} srcSet={cdnImageSrcSet(src, [320, 480, 640, 960, 1280])}
      sizes="(min-width: 1024px) 600px, 100vw" decoding="async" alt="" aria-hidden="true"
      className={className} loading="lazy" onError={() => setFailedSrc(src)} />
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden select-none">
      <div className="absolute -inset-1/2 flex -rotate-[24deg] flex-col items-center justify-evenly text-center text-sm font-bold tracking-widest text-white/35">
        {Array.from({ length: 16 }, (_, row) => (
          <span key={row} className="whitespace-nowrap" style={{ marginLeft: row % 2 ? 96 : 0 }}>
            {'RIFTN\u2003\u2003\u2003'.repeat(24)}
          </span>
        ))}
      </div>
    </div>
  </>;
}
