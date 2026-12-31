import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Back from '@/components/ui/cut-icons/back';
import Clock from '@/components/ui/cut-icons/clock';
import Next from '@/components/ui/cut-icons/next';
import Pause from '@/components/ui/cut-icons/pause';
import Play from '@/components/ui/cut-icons/play';
import Share from '@/components/ui/cut-icons/share';
import { formatCount } from '@/lib/format-count';
import { wait } from './beat';
import { left as yearLeft } from './newyear';

export type Now = { people: number; halls: { name: string; title: string; here: number }[] };
/** Where somebody wants to go: just in, to a corner of their own, or to a hall that is on. */
export type Bound = 'in' | 'free' | { name: string; title: string };
type Props = { kids: boolean; now?: Now; going: boolean; film: boolean; copied: boolean; onFilm: () => void; onEnter: (to: Bound) => void; onLeave: () => void; onShare: () => void };

/** How long until the light show, second by second. On New Year's Eve: until midnight. */
function ShowClock({ hosting }: { hosting: boolean }) {
  const { t } = useTranslation(), [left, setLeft] = useState(() => wait(Date.now(), hosting)), [year, setYear] = useState(() => yearLeft(Date.now()));
  useEffect(() => { const look = () => { setLeft(wait(Date.now(), hosting)); setYear(yearLeft(Date.now())); }, timer = setInterval(look, 1000); look(); return () => clearInterval(timer); }, [hosting]);
  if (year) return <p className="square-clock" data-on><Clock />{t('square.newYearIn', { defaultValue: 'New Year in {{time}}', time: year })}</p>;
  return <p className="square-clock" data-on={!left || undefined}><Clock />{left ? t('square.showIn', { defaultValue: 'Light show in {{time}}', time: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` }) : t('square.showOn', 'Light show on now')}</p>;
}

/** The page in front of the square: what it is, who is in there, and the ways in. */
export function Gate({ kids, now, going, film, copied, onFilm, onEnter, onLeave, onShare }: Props) {
  const { t } = useTranslation(), halls = kids ? [] : now?.halls.slice(0, 3) ?? [], touch = matchMedia('(pointer: coarse)').matches;
  const here = (count: number) => t('square.here', { defaultValue: '{{people}} here', people: formatCount(count) });
  return <main className="square-gate" data-going={going || undefined} ref={page => { page?.toggleAttribute('inert', going); }}>
    <header>
      <button className="square-icon" aria-label={t('common.back', 'Back')} onClick={onLeave}><Back /></button>
      <button className="square-icon" aria-label={t('square.share', 'Share')} onClick={onShare}><Share /></button>
      {copied && <span role="status" className="square-copied">{t('square.copied', 'Link copied')}</span>}
    </header>
    <div className="square-words">
      {!kids && <p className="square-open"><i />{(now?.people ?? 0) > 1 ? here(now!.people) : t('square.always', 'Open day and night')}</p>}
      <h1>{t('square.title', 'Town Hall Square')}</h1>
      <p>{kids ? t('square.kids', 'The square is closed in Kids Mode.') : t('square.intro', 'Walk in, stand with other people, and listen to whoever is talking. Any free corner is yours to host.')}</p>
      {!kids && <div className="square-ways">
        <button className="square-main" onClick={() => onEnter('in')} onPointerEnter={() => void import('./walk')}>{t('square.enter', 'Walk in')}</button>
        <button className="square-quiet" onClick={() => onEnter('free')}>{t('square.hostOne', 'Host a town hall')}</button>
      </div>}
      {!!halls.length && <ul aria-label={t('square.now', 'Town halls on now')}>{halls.map(one => <li key={one.name + one.title}><button onClick={() => onEnter(one)}><i /><span><b><bdi>{one.title}</bdi></b><span><bdi>{one.name}</bdi> · {here(one.here)}</span></span><Next /></button></li>)}</ul>}
    </div>
    {!kids && <footer>
      <p className="square-tips">{touch ? t('square.tipsTouch', 'Walk with the stick and hold it to run. Drag to look around.') : t('square.tips', 'Walk with the arrows or WASD and hold to run. Drag to look around.')}</p>
      <ShowClock hosting={!!now?.halls.length} />
      <button className="square-icon" aria-label={film ? t('square.filmStop', 'Stop the film') : t('square.filmPlay', 'Play the film')} onClick={onFilm}>{film ? <Pause /> : <Play />}</button>
    </footer>}
  </main>;
}
