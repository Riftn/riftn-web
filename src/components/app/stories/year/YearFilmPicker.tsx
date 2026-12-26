import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import Download from '@/components/ui/cut-icons/download';
import Music from '@/components/ui/cut-icons/music';
import { Switch } from '@/components/ui/switch';
import type { YearFilm, YearShare } from './year';
import { FILM_MOST, FILM_PAGE, filmLength, firstPicks, togglePick } from './year-film-picks';
import { yearTurn } from './year-turn';

/** The pages someone wants in their video, tapped in the order they play. */
export function YearFilmPicker({ page, slides, actions, film }: YearShare & { film: YearFilm }) {
  const { t } = useTranslation();
  const [picks, setPicks] = useState(() => firstPicks(slides, page));
  const [music, setMusic] = useState(true);
  const [thumbs, setThumbs] = useState<(string | null)[]>([]);
  /** How much of the video is made, from 0 to 1. Null when none is being made. */
  const [done, setDone] = useState<number | null>(null);
  const work = useRef<AbortController | null>(null);
  /** The last one, for when they save it and then post it. */
  const made = useRef<{ key: string; file: File } | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      for (const [i, slide] of slides.entries()) {
        const src = await film.thumb(slide);
        if (!alive) return;
        setThumbs(had => { const next = [...had]; next[i] = src; return next; });
      }
    })();
    return () => { alive = false; };
  }, [slides, film]);
  useEffect(() => () => { work.current?.abort(); yearTurn.asleep = false; }, []);

  const make = async (then: (file: File) => void | Promise<void>) => {
    if (work.current || !picks.length) return;
    const key = `${picks.join()}:${music}`;
    const stop = new AbortController();
    work.current = stop;
    try {
      if (made.current?.key !== key) {
        setDone(0);
        yearTurn.asleep = true;
        const file = await film.make(picks.map(i => slides[i]), { music, onProgress: setDone, signal: stop.signal });
        if (!file || stop.signal.aborted) return;
        made.current = { key, file };
      }
      await then(made.current.file);
    } catch (error) {
      if (stop.signal.aborted) return;
      console.error('[year] video', error);
      toast.error(t('year.videoFailed', { defaultValue: "Couldn't make your video. Try again." }));
    } finally {
      yearTurn.asleep = false;
      if (work.current === stop) work.current = null;
      if (!stop.signal.aborted) setDone(null);
    }
  };
  const cancel = () => { work.current?.abort(); work.current = null; setDone(null); };
  const seconds = picks.length * FILM_PAGE;
  const busy = done !== null;
  const full = picks.length >= FILM_MOST;

  return (
    <>
      <div data-ys-main>
        <div data-yf-pages role="group" aria-label={t('year.videoPages', { defaultValue: 'Pages in your video' })}>
          {slides.map((slide, i) => {
            const order = picks.indexOf(i) + 1;
            return (
              <button key={i} type="button" data-yf-page aria-pressed={order > 0} aria-label={t('year.videoPage', { page: i + 1, defaultValue: 'Page {{page}}' })}
                disabled={busy || (full && !order)} onClick={() => setPicks(had => togglePick(had, i))}>
                {thumbs[i] && <img src={thumbs[i]!} alt="" draggable={false} />}
                <em aria-hidden>{order || ''}</em>
              </button>
            );
          })}
        </div>
        <div data-ys-side>
          <p data-yf-sum><span>{t('year.videoPicked', { count: picks.length, defaultValue_one: '{{count}} page', defaultValue_other: '{{count}} pages' })}</span><span>{filmLength(picks.length)}</span></p>
          <p data-ys-note>{full
            ? t('year.videoFull', { most: FILM_MOST, defaultValue: 'A video takes {{most}} pages at most.' })
            : t('year.videoNote', { defaultValue: 'Tap the pages you want. They play in the order you tap.' })}</p>
          {busy ? (
            <div data-yf-making role="status">
              <p data-yf-sum><span>{t('year.videoMaking', { defaultValue: 'Making your video' })}</span><span>{Math.floor(done * 100)}%</span></p>
              <i><b style={{ transform: `scaleX(${done})` }} /></i>
              <button type="button" data-ys-key onClick={cancel}>{t('common.cancel', { defaultValue: 'Cancel' })}</button>
            </div>
          ) : (
            <>
              <button type="button" data-ys-key data-main disabled={!picks.length} onClick={() => void make(file => actions.post(file, page, seconds))}>{t('year.sharePost', { defaultValue: 'Share as post' })}</button>
              <div data-ys-row>
                <button type="button" data-ys-key disabled={!picks.length} onClick={() => void make(file => actions.story(file, page, seconds))}>{t('year.shareStoryShort', { defaultValue: 'Add to story' })}</button>
                <button type="button" data-ys-key disabled={!picks.length} onClick={() => void make(film.save)}><Download className="size-[18px]" />{t('common.save', { defaultValue: 'Save' })}</button>
              </div>
            </>
          )}
        </div>
      </div>
      <label data-ys-link>
        <span data-yf-song>
          <Music className="size-5" />
          <span>
            <b>{t('year.videoMusic', { defaultValue: 'Add music' })}</b>
            <small>{t('year.videoSong', { defaultValue: 'Midnight, the song of your wrap up' })}</small>
          </span>
        </span>
        <Switch checked={music} disabled={busy} onCheckedChange={setMusic} />
      </label>
    </>
  );
}
