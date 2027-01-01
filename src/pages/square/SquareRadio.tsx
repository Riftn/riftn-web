import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import Close from '@/components/ui/cut-icons/close';
import Mute from '@/components/ui/cut-icons/mute';
import Next from '@/components/ui/cut-icons/next-track';
import Previous from '@/components/ui/cut-icons/previous';
import Volume from '@/components/ui/cut-icons/volume';
import { trackEvent } from '@/lib/analytics';
import { getStationsByGenre, RADIO_GENRES, registerStationClick, type RadioGenreId } from '@/lib/api/radio-browser';
import { useRadioFavorites } from '@/lib/radio-favorites';
import { playable, type Tuned } from './radio';
import type { Walk } from './walk';

type Kind = RadioGenreId | 'mine';
const KEPT = 'riftn.square.station', FIRST: Kind = 'electronic';
/** After so many stations in a row that do not answer, it is the line and not the stations. */
const TRIES = 8;
const kept = (): { kind: Kind; id: string } => {
  try { const { kind, id } = JSON.parse(localStorage.getItem(KEPT) ?? ''); if (kind === 'mine' || RADIO_GENRES.some(genre => genre.id === kind)) return { kind, id: String(id) }; } catch { /* nothing kept yet */ }
  return { kind: FIRST, id: '' };
};

/** Riftn Radio in the stand: it plays while you are in the square, and tapping it lets you pick the station. Only for you. */
export function SquareRadio({ walk, ready, on, quiet, shown, onSwitch, onClose }: { walk: RefObject<Walk | null>; ready: boolean; on: boolean; quiet?: boolean; shown: boolean; onSwitch: () => void; onClose: () => void }) {
  const { t } = useTranslation(), mine = useRadioFavorites();
  const [pick, setPick] = useState(kept), [state, setState] = useState<Tuned>('off'), way = useRef(1), failed = useRef(0), counted = useRef(''), panel = useRef<HTMLDivElement>(null);
  const own = pick.kind === 'mine' && mine.length > 0, genre: RadioGenreId = pick.kind === 'mine' ? FIRST as RadioGenreId : pick.kind;
  const found = useQuery({ queryKey: ['radio-stations', genre], enabled: ready && !quiet && on && !own, staleTime: 5 * 60_000, queryFn: () => getStationsByGenre(genre, 50) });
  const list = useMemo(() => playable(own ? mine : found.data ?? []), [own, mine, found.data]);
  const at = Math.max(0, list.findIndex(({ stationuuid }) => stationuuid === pick.id)), station = list[at], url = station ? station.url_resolved || station.url : '';

  const keep = (next: { kind: Kind; id: string }) => { setPick(next); try { localStorage.setItem(KEPT, JSON.stringify(next)); } catch { /* a private window forgets it */ } };
  const step = (by: number) => { way.current = by; const next = list[(at + by + list.length) % list.length]; if (next) keep({ kind: own ? 'mine' : genre, id: next.stationuuid }); };
  const turn = (by: number) => { failed.current = 0; step(by); trackEvent('square_station', { kind: own ? 'mine' : genre }); };

  const heard = useRef<(next: Tuned) => void>(() => {});
  heard.current = next => {
    setState(next);
    if (next === 'on') { failed.current = 0; if (station && counted.current !== station.stationuuid) void registerStationClick(counted.current = station.stationuuid); }
    // One that does not answer is passed over.
    if (next === 'broken' && list.length > 1 && ++failed.current < TRIES) step(way.current);
  };
  useEffect(() => { if (ready) walk.current?.station(on && !quiet ? url : '', next => heard.current(next)); }, [walk, ready, on, quiet, url]);

  useEffect(() => { if (shown) panel.current?.focus({ preventScroll: true }); }, [shown]);

  if (!shown) return null;
  const lost = found.isError || failed.current >= TRIES || (found.isSuccess && !list.length);
  return <div ref={panel} tabIndex={-1} className="square-radio" role="group" onKeyDown={event => { if (event.key === 'Escape') onClose(); }} aria-label={t('square.radio', 'Riftn Radio')}>
    <button className="square-icon" aria-label={on ? t('square.musicOff', 'Turn the music off') : t('square.musicOn', 'Turn the music on')} aria-pressed={on} onClick={onSwitch}>{on ? <Volume /> : <Mute />}</button>
    <select aria-label={t('square.genre', 'Kind of music')} value={own ? 'mine' : genre} disabled={!on} onChange={event => { failed.current = 0; way.current = 1; keep({ kind: event.target.value as Kind, id: '' }); }}>
      {mine.length > 0 && <option value="mine">{t('square.favorites', 'My favorites')}</option>}
      {RADIO_GENRES.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
    </select>
    <button className="square-icon" aria-label={t('square.stationBack', 'Previous station')} disabled={!on || list.length < 2} onClick={() => turn(-1)}><Previous /></button>
    <p role="status"><b dir="auto">{!on ? t('square.radio', 'Riftn Radio') : lost ? t('square.noStation', 'No station right now') : station?.name.trim() ?? t('square.tuning', 'Tuning in…')}</b>
      {on && !lost && state === 'tuning' && station && <span>{t('square.tuning', 'Tuning in…')}</span>}</p>
    <button className="square-icon" aria-label={t('square.stationNext', 'Next station')} disabled={!on || list.length < 2} onClick={() => turn(1)}><Next /></button>
    <button className="square-icon" aria-label={t('common.close', 'Close')} onClick={onClose}><Close /></button>
  </div>;
}
