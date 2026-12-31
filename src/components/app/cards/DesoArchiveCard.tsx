import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { archiveImage, archiveOriginal, archiveVideo, type DesoArchiveSource } from '@/lib/deso-archive';

/** Deliberately never use Riftn's CDN helper, proxy, player transcoder, or
 * thumbnail service. Only a viewer's browser connects to the original host
 * after explicit interaction. Source link always remains available. */
export function DesoArchiveCard({ archive }: { archive: DesoArchiveSource }) {
  const { t } = useTranslation();
  const [shown, setShown] = useState(false);
  const [failed, setFailed] = useState(false);
  const original = archiveOriginal(archive.postHash);
  if (!original) return null;
  const images = (Array.isArray(archive.images) ? archive.images : []).slice(0,20).map(archiveImage).filter((value): value is string => !!value);
  const video = archiveVideo(archive.video, archive.videoKind);
  const hasMedia = images.length > 0 || !!video;
  return <section className="rounded-xl border border-border bg-card p-3 mt-2 flex flex-col gap-2" onClick={event => event.stopPropagation()}>
    <div className="flex items-center justify-between gap-2 flex-wrap">
      <span className="font-semibold text-sm">{t('migrate.deso.hosted', 'Hosted on DeSo')}</span>
      <a href={original} rel="noopener noreferrer" target="_blank" className="text-sm underline">{t('migrate.deso.original', 'Original DeSo post')}</a>
    </div>
    {hasMedia && !shown && <Button variant="outline" type="button" className="self-start" onClick={() => setShown(true)}>{t('migrate.deso.showMedia', 'Show original media')}</Button>}
    {shown && <>
      {images.length > 0 && <div className="grid grid-cols-2 gap-2">
        {images.map((url,i) => <img key={i} src={url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="w-full max-h-80 object-contain rounded-lg" />)}
      </div>}
      {video && (archive.videoKind === 'stream'
        ? <iframe title={t('migrate.deso.video', 'Attached video')} src={video} className="w-full aspect-video rounded-lg border-none" sandbox="allow-scripts allow-same-origin allow-presentation" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
        : <video src={video} controls preload="none" onError={() => setFailed(true)} className="w-full max-h-96 rounded-lg" />)}
      <p className="text-xs text-muted-foreground">{t('migrate.deso.fallback', 'If the media cannot play here, open the original post.')}</p>
    </>}
    {(archive.sourceLinkOnly || failed || (!hasMedia && (archive.images?.length || archive.video))) &&
      <p className="text-xs text-muted-foreground">{t('migrate.deso.linkOnly', 'Some media is available only on the source post.')}</p>}
  </section>;
}
