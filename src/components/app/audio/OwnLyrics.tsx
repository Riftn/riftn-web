/** The words the creator wrote for this song: a Lyrics button, and on computers the line being sung with its neighbours. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MicVocal } from 'lucide-react';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { usePostLyrics } from '@/hooks/use-post-lyrics';
import { ownLineAt } from '@/lib/own-lyrics';
import './own-lyrics.css';

const LOOK_MS = 200;

export function OwnLyrics({ tokenId, kind, player }: {
  tokenId: string;
  kind: 'audio' | 'video';
  /** Where the song is, in seconds, or null while nothing plays it. */
  player: { time: () => number | null; seek: (seconds: number) => void };
}) {
  const { t } = useTranslation();
  const lines = usePostLyrics(tokenId, kind);
  const timed = useMemo(() => lines.some((line) => line.start !== null), [lines]);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1);
  const playerRef = useRef(player);
  playerRef.current = player;
  const current = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!timed) { setAt(-1); return; }
    const look = () => {
      const time = playerRef.current.time();
      setAt(time === null ? -1 : ownLineAt(lines, time));
    };
    look();
    const id = window.setInterval(look, LOOK_MS);
    return () => window.clearInterval(id);
  }, [lines, timed]);

  useEffect(() => {
    if (open) current.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [at, open]);

  if (!lines.length) return null;
  const sung = lines.map((line, index) => ({ ...line, index })).filter((line) => line.start !== null && line.text);
  const spot = Math.max(0, sung.findIndex((line) => line.index === at));

  return (
    <div data-own-lyrics onClick={(event) => event.stopPropagation()}>
      {timed && (
        <button type="button" className="own-lyrics-now" aria-label={t('audioPost.lyrics')} onClick={() => setOpen(true)}>
          {[spot - 1, spot, spot + 1].map((n) => (
            <span key={n} data-now={(at >= 0 && n === spot) || undefined}>{sung[n]?.text || '\u00a0'}</span>
          ))}
        </button>
      )}
      <KitButton variant="quiet" onClick={() => setOpen(true)}>
        <MicVocal className="h-4 w-4" />
        {t('audioPost.lyrics')}
      </KitButton>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent column glass className="max-h-[80dvh]">
          <DrawerHeader><DrawerTitle className="text-white">{t('audioPost.lyrics')}</DrawerTitle></DrawerHeader>
          <div className="own-lyrics-all text-white" data-timed={timed || undefined} data-vaul-no-drag>
            {lines.map((line, index) => {
              if (!line.text) return <div key={index} className="h-4" />;
              const now = index === at;
              const mark = now ? (node: HTMLElement | null) => { current.current = node; } : undefined;
              return line.start === null
                ? <p key={index} ref={mark}>{line.text}</p>
                : <button key={index} type="button" ref={mark} data-now={now || undefined} aria-current={now || undefined} onClick={() => player.seek(line.start!)}>{line.text}</button>;
            })}
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
