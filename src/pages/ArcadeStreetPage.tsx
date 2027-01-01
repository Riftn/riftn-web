import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useArcadePlaces, type ArcadePlace } from '@/components/app/arcade/arcade-places';
import ArcadeStreet, { MakeGame } from '@/components/app/arcade/ArcadeStreet';
import { ArcadeNight } from '@/components/app/arcade/ArcadeNight';
import { can3D } from '@/components/app/arcade/arcade-view';
import { trackEvent } from '@/lib/analytics';

/** The app shows its plain list after 20 seconds, so a slow answer about the games may not hold the street up. */
const WAIT_MS = 1500;
/** Still not there after this long: worth knowing where it got to. */
const LATE_MS = 12_000;

type Bridge = { postMessage: (message: string) => void };
const ArcadeScores = lazy(() => import('@/components/app/arcade/ArcadeScores'));

function ListScores({ places, say, person }: { places: ArcadePlace[]; say: (message: string) => void; person: (username: string) => void }) {
  const [selected, select] = useState<string | null>('');
  useEffect(() => { say('arcade:boards:ready'); }, [say]);
  return <ArcadeScores places={places} selected={selected} person={person}
    select={id => { if (id === null) say('arcade:back'); else select(id); }} />;
}

/** Games older apps have no screen for: tapping one there would say it doesn't exist. An app that can open one names it in `?opens=`. */
const WEB_ONLY = new Set(['smashed', 'barca', 'love-lock-bridge']);

/** Open on the website only for now: older apps show the building with "Coming soon" on it. */
const APP_SOON = new Set(['last-chad-standing']);

/**
 * The Arcade street by itself, for the phone app: it is shown inside the app's
 * own Arcade screen, which opens the games and people it names. In a browser
 * the address goes to the Arcade. `?without=a,b` leaves games out, `?hq=1` says
 * the app can open HQ, `?opens=a,b` names the newer games it can open, `?top=` and
 * `?bottom=` keep the words clear of the phone's own bars.
 */
export default function ArcadeStreetPage() {
  const [params] = useSearchParams();
  const bridge = (window as Window & { ReactNativeWebView?: Bridge }).ReactNativeWebView;
  const say = useCallback((message: string) => bridge?.postMessage(message), [bridge]);
  const { t } = useTranslation();
  const { places: all, pending } = useArcadePlaces(null);
  const without = params.get('without')?.split(',') ?? [];
  const opens = params.get('opens')?.split(',') ?? [];
  const soon = t('copy.4f7d64017689', { defaultValue: 'Coming soon' });
  const places = all.map((place) => APP_SOON.has(place.id) && !opens.includes(place.id) ? { ...place, soon: true, href: '', action: soon, price: soon, cost: soon } : place);
  const boardsOnly = params.get('boards') === '1';
  const able = boardsOnly || can3D();
  const person = (username: string) => {
    if (username && !/[:/\\]/.test(username)) say('arcade:person:' + username);
  };
  const top = Number(params.get('top')) || 0, bottom = Number(params.get('bottom')) || 0;
  useEffect(() => {
    const { style } = document.documentElement;
    style.setProperty('--street-top', `${top}px`);
    style.setProperty('--street-bottom', `${bottom}px`);
  }, [top, bottom]);
  useEffect(() => { if (!able) say('arcade:list'); }, [able, say]);
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setWaited(true), WAIT_MS);
    return () => clearTimeout(timer);
  }, []);
  const open = !pending || waited;
  // The games that stood here when it opened stay, or the street would be built again under somebody's feet.
  const standing = useRef<string[] | null>(null);
  // An app without poker shows neither its table nor its scores.
  const listed = places.filter((place) => !place.external && !place.listing?.hidden && !without.includes(place.id) && (place.id !== 'poker' || opens.includes('poker')));
  const shown = listed.filter((place) => (!WEB_ONLY.has(place.id) || opens.includes(place.id)) && (place.id !== 'hq' || params.get('hq') === '1'));
  if (open) standing.current ??= shown.map((place) => place.id);

  const stage = useRef('games'), told = useRef(false), games = useRef(0);
  if (open && stage.current === 'games') { stage.current = 'street'; games.current = Math.round(performance.now()); }
  const report = useCallback((outcome: string, took: Record<string, number> = {}) => {
    if (told.current || !bridge) return;
    told.current = true;
    trackEvent('arcade_speed', { outcome, stage: stage.current, games_ms: games.current, total_ms: Math.round(performance.now()), ...took });
  }, [bridge]);
  useEffect(() => {
    if (boardsOnly) return;
    const timer = setTimeout(() => report('late'), LATE_MS);
    return () => clearTimeout(timer);
  }, [report, boardsOnly]);

  if (!bridge) return <Navigate to="/arcade" replace />;
  if (!open || !able) return <ArcadeNight />;
  if (boardsOnly) return <Suspense fallback={null}><ListScores places={listed} say={say} person={person} /></Suspense>;
  return (
    <ArcadeStreet
      // A board only shows who leads, so it can hold a game this app has no screen for.
      scorePlaces={listed}
      onPlayer={person}
      // The native bridge only accepts game slugs installed in the app.
      places={shown.filter((place) => standing.current?.includes(place.id))}
      onList={() => say('arcade:list')}
      onFailed={() => { report('failed'); say('arcade:list'); }}
      onBack={() => say('arcade:back')}
      // Apps from before the portal only know the way back.
      onHome={() => say(params.get('home') ? 'arcade:home' : 'arcade:back')}
      onReady={(took) => { stage.current = 'ready'; say('arcade:ready'); report('ready', took); }}
      open={(what: 'game' | 'person', place: ArcadePlace, href: string) => say(what === 'game' ? `arcade:game:${place.id}:${href}` : `arcade:person:${place.maker.username ?? place.maker.profileUrl ?? ''}`)}
    >
      {params.get('make') === '1' && (
        <MakeGame onBuild={() => say('arcade:build')} onSubmit={() => say('arcade:submit')} />
      )}
    </ArcadeStreet>
  );
}
