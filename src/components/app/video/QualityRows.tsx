import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Check from '@/components/ui/cut-icons/check';
import { ChevronDown } from 'lucide-react';
import { readNativeChoices, videoQuality, selectVideoQuality } from '@/lib/hls-vod';

export function QualityRows({ video }: { video: HTMLVideoElement | null }) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [, refresh] = useState(0);
  useEffect(() => {
    const update = () => refresh(n => n + 1);
    video?.addEventListener('qualitychange', update);
    const controller = new AbortController();
    if (video) void readNativeChoices(video, controller.signal).catch(() => {});
    return () => {
      controller.abort();
      video?.removeEventListener('qualitychange', update);
    };
  }, [video]);
  if (!video) return null;
  const { choices, selected } = videoQuality(video);
  if (!choices.length) return null;
  const label = (size: number) => size === 0 ? t('player.auto', 'Auto') : size === 2160 ? '2160p (4K)' : size + 'p';
  const row = 'flex min-h-11 w-full items-center gap-3 px-4 text-left text-sm text-white hover:bg-white/10';
  return (
    <div onClick={event => event.stopPropagation()}>
      <button type="button" className={row} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        <span className="flex-1">{t('player.quality', 'Quality')}</span>
        {label(selected)}
        <ChevronDown className="h-4 w-4" />
      </button>
      {expanded && <div className="max-h-[32dvh] overflow-y-auto">
        {[0, ...choices].map(size => (
          <button key={size} type="button" className={row} aria-pressed={selected === size}
            onClick={() => { selectVideoQuality(video, size); setExpanded(false); }}>
            <span className="flex-1">{label(size)}</span>
            {selected === size && <Check className="h-4 w-4" />}
          </button>
        ))}
      </div>}
    </div>
  );
}
