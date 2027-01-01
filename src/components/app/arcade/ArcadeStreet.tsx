import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useReducedMotion } from 'framer-motion';
import { Trophy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Add from '@/components/ui/cut-icons/add';
import Back from '@/components/ui/cut-icons/back';
import More from '@/components/ui/cut-icons/more';
import Next from '@/components/ui/cut-icons/next';
import ExitFullscreen from '@/components/ui/cut-icons/exit-fullscreen';
import Fullscreen from '@/components/ui/cut-icons/fullscreen';
import Home from '@/components/ui/cut-icons/home';
import Pause from '@/components/ui/cut-icons/pause';
import Play from '@/components/ui/cut-icons/play';
import Search from '@/components/ui/cut-icons/search';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useSquareNow } from '@/hooks/use-square-now';
import { factsOf } from '@/config/arcade-finder';
import { formatCount } from '@/lib/format-count';
import { profilePath } from '@/lib/profile-path';
import { FindOnStreet } from './ArcadeFinder';
import { StreetLights } from './ArcadeNight';
import { powerUp } from './street-lights';
import { StreetLook, StreetPad } from './StreetPad';
import { SQUARE, type ArcadePlace } from './arcade-places';
import { chooseMotion, HOME, soon, wantsMotion } from './arcade-view';
import { carry } from './street/portal';
import { openCurtain, prepareCurtain } from './loaders/curtain';
import { parkStreet, roomFor, streetParked, takeStreet } from './street/parked';
import { PAD_LOOK, type PadLook } from '@/lib/pad-look';
import { nightStart } from './street/moonlight';
import { openStreet, type Street, type StreetEvents, type Way } from './street/world';
import { NEXT, PREVIOUS, type Sight } from './street/marquee';
import './arcade-street.css';

const ArcadeScores = lazy(() => import('./ArcadeScores'));

/** Under the town hall: how many are in there now, and who is speaking. Nothing while it is empty. */
function SquareLine() {
  const { t } = useTranslation();
  const { now } = useSquareNow();
  const hall = now?.halls[0];
  return <>{now?.people ? [t('square.here', { defaultValue: '{{people}} here', people: formatCount(now.people) }), hall && `${hall.name}: ${hall.title}`].filter(Boolean).join(' · ') : null}</>;
}

interface ArcadeStreetProps {
  places: ArcadePlace[];
  scorePlaces?: ArcadePlace[];
  wallet?: string | null;
  onPlayer?: (username: string) => void;
  /** 3D is not possible here after all. */
  onFailed: () => void;
  onList: () => void;
  onBack?: () => void;
  /** Through the big portal at the start of the street. */
  onHome: () => void;
  onReady?: (took: Record<string, number>) => void;
  /** Set inside the app, which opens games and people on its own screens. */
  open?: (what: 'game' | 'person', place: ArcadePlace, href: string) => void;
  /** "Make a game" and its menu. */
  children?: ReactNode;
}

export default function ArcadeStreet({ places, scorePlaces, wallet, onPlayer, onFailed, onList, onBack, onHome, onReady, open, children }: ArcadeStreetProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const calm = Boolean(useReducedMotion());
  const [moves, setMoves] = useState(wantsMotion);
  const still = calm && !moves;
  const host = useRef<HTMLDivElement>(null), street = useRef<Street | null>(null);
  const [finding, setFinding] = useState(false);
  const [scores, setScores] = useState<string | null>(null);
  const [inSight, setInSight] = useState<Sight>('');
  /** Pages turned by hand on the scoreboard, either way. */
  const [page, setPage] = useState(0);
  const scoreTitle = t('leaderboard.title');
  const [at, setAt] = useState<number | null>(null);
  const [focused, setFocused] = useState(false);
  const [moved, setMoved] = useState(false);
  const [narrow, setNarrow] = useState(() => window.innerWidth / window.innerHeight <= 0.85);
  // A phone may take the graphics card away from a page in the background: the street is built again on the way back.
  const [built, setBuilt] = useState(0);
  const lostAt = useRef(-Infinity);
  const ids = places.map((place) => place.id).join();
  // The same games, shape and movement: only then is a street from before this one.
  const key = [ids, narrow, still].join('|');
  const [ready, setReady] = useState(() => streetParked(key));
  // The scoreboard is filled once the street stands, wherever you are, and stays filled.
  const [scored, setScored] = useState(false);
  useEffect(() => {
    if (!ready || scored) return;
    const timer = window.setTimeout(() => setScored(true), 1000);
    return () => window.clearTimeout(timer);
  }, [ready, scored]);
  const nearby = useRef(-1);
  // Every visit starts at the entrance. Only a street built again under your feet, on a turned phone, puts you back where you stood.
  const stood = useRef('');
  const latest = useRef({ places, onReady, onFailed, scoreTitle });
  latest.current = { places, onReady, onFailed, scoreTitle };

  useEffect(prepareCurtain, []);
  /** The game somebody has just gone into. */
  const playing = useRef<string | null>(null);
  const go = (place: ArcadePlace, href = place.href) => {
    if (place.soon) return;
    playing.current = place.external || open ? null : place.id;
    if (place.external) window.open(href, '_blank', 'noopener,noreferrer');
    else if (open) open('game', place, href);
    else {
      openCurtain(place, href);
      navigate(href, { state: { from: 'arcade' } });
    }
  };
  const visit = (place: ArcadePlace) => {
    const { username, profileUrl } = place.maker;
    if (open) open('person', place, username ? profilePath(username) : profileUrl ?? '');
    else if (username) navigate(profilePath(username));
    else if (profileUrl) window.open(profileUrl, '_blank', 'noopener,noreferrer');
  };
  // The app opens the game on its own screen, over this one.
  const arrive = (picture: HTMLCanvasElement, home: boolean) => { if (!open) carry(picture, home); };
  const act = useRef({ go, visit, arrive, onHome });
  act.current = { go, visit, arrive, onHome };

  useEffect(() => {
    let width = window.innerWidth;
    const turned = () => {
      // A phone's keyboard only takes height. That is no turn, and the street stays as it is.
      if (window.innerWidth === width && window.matchMedia('(pointer: coarse)').matches) return;
      width = window.innerWidth;
      setNarrow(width / window.innerHeight <= 0.85);
    };
    window.addEventListener('resize', turned);
    return () => window.removeEventListener('resize', turned);
  }, []);

  // The street is built once for the games that are on it, and again only when those change or the phone is turned.
  useLayoutEffect(() => {
    let gone = false;
    playing.current = null;
    const kept = takeStreet(key);
    setReady(Boolean(kept));
    setInSight('');
    const now = () => latest.current.places, began = performance.now();
    let lettered = 0, stands = 0;
    const events: StreetEvents = {
      at: (index, settled) => {
        setAt(index);
        setFocused(settled);
        if (index !== null) stood.current = settled ? now()[index]?.id ?? '' : '';
      },
      moved: () => setMoved(true),
      scoreTitle: latest.current.scoreTitle,
      scores: (id) => id === NEXT ? setPage(now => now + 1) : id === PREVIOUS ? setPage(now => now - 1) : setScores(id),
      reading: setInSight,
      enter: (index, picture) => { if (picture) act.current.arrive(picture, index === HOME); if (index === HOME) act.current.onHome(); else act.current.go(now()[index]); },
      maker: (index) => act.current.visit(now()[index]),
      ready: (took) => { setReady(true); latest.current.onReady?.({ fonts_ms: Math.round(lettered - began), build_ms: Math.round(stands - lettered), ...took }); },
      lit: () => setRevealed(true),
      failed: () => {
        const now = performance.now(), again = now - lostAt.current > 10_000;
        lostAt.current = now;
        if (!again) { latest.current.onFailed(); return; }
        const rebuild = () => { if (document.hidden) return; document.removeEventListener('visibilitychange', rebuild); if (!gone) setBuilt((times) => times + 1); };
        document.addEventListener('visibilitychange', rebuild);
        rebuild();
      },
    };
    if (kept && host.current) {
      kept.wake(host.current, events);
      kept.repaint(now());
      street.current = kept;
    // Signs are painted, so their letters have to be here first.
    } else void soon(Promise.all(['600 40px Manrope', '700 40px Manrope', '400 40px Manrope'].map((face) => document.fonts?.load(face))), 1500).then(() => {
      if (gone || !host.current) return;
      lettered = performance.now();
      try {
        street.current = openStreet(host.current, now(), now().findIndex((place) => place.id === stood.current), still, events);
        stands = performance.now();
      } catch { latest.current.onFailed(); }
    });
    return () => {
      gone = true;
      const one = street.current, game = playing.current;
      street.current = null;
      if (one && !(game && roomFor(factsOf(game).ram) && parkStreet(one, key))) one.close();
    };
  }, [built, key, narrow, still]);
  useEffect(() => { street.current?.repaint(places); }, [places]);
  // Back again: from a page that had not opened yet, or from the app's own game screen.
  useEffect(() => {
    const outside = () => street.current?.outside();
    const cover = () => street.current?.cover();
    window.addEventListener('arcade:outside', outside);
    window.addEventListener('arcade:covered', cover);
    window.addEventListener('popstate', outside);
    return () => { window.removeEventListener('arcade:covered', cover); window.removeEventListener('arcade:outside', outside); window.removeEventListener('popstate', outside); };
  }, []);

  // W A S D by where the keys are, so other keyboards walk with the same fingers.
  useEffect(() => {
    const ways: Record<string, Way> = {
      KeyW: 'on', ArrowUp: 'on', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', KeyD: 'right',
      ArrowLeft: 'turnLeft', ArrowRight: 'turnRight', ShiftLeft: 'run', ShiftRight: 'run',
    };
    const busy = (event: KeyboardEvent) => event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || Boolean(document.querySelector('[role="dialog"], [role="menu"]'))
      || Boolean((event.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable="true"]'));
    const down = (event: KeyboardEvent) => {
      if (busy(event)) return;
      const walk = ways[event.code], jump: Record<string, () => void> = {
        PageDown: () => street.current?.step(1), PageUp: () => street.current?.step(-1),
        Home: () => street.current?.walkTo(-1), End: () => street.current?.walkTo(latest.current.places.length - 1),
        Escape: () => street.current?.free(),
      };
      if (walk) street.current?.hold(walk, true);
      else if (event.code === 'KeyE' && !event.repeat && nearby.current !== -1) street.current?.enter(nearby.current);
      else if (jump[event.key]) jump[event.key]();
      else return;
      if (walk !== 'run' && event.key !== 'Escape') event.preventDefault();
    };
    const up = (event: KeyboardEvent) => { if (ways[event.code]) street.current?.hold(ways[event.code], false); };
    const drop = () => (Object.values(ways)).forEach((way) => street.current?.hold(way, false));
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', drop);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', drop); };
  }, []);

  // The right stick of a controller. Everything else it does arrives as keys.
  const [padded, setPadded] = useState(() => 'pad' in document.documentElement.dataset);
  useEffect(() => {
    const turn = (event: Event) => { const { x, y } = (event as PadLook).detail; setPadded(true); street.current?.look(x * 0.55, y * 0.55); };
    const plugged = () => setPadded(true);
    window.addEventListener(PAD_LOOK, turn);
    window.addEventListener('gamepadconnected', plugged);
    return () => { window.removeEventListener(PAD_LOOK, turn); window.removeEventListener('gamepadconnected', plugged); };
  }, []);

  const [full, setFull] = useState(() => Boolean(document.fullscreenElement));
  useEffect(() => {
    const changed = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', changed);
    return () => document.removeEventListener('fullscreenchange', changed);
  }, []);

  // The street comes up in the dark and switches its own lights on. Input stays
  // live, so a visitor can walk straight through the sequence.
  const [revealed, setRevealed] = useState(ready);
  useEffect(() => {
    if (revealed) return;
    const enter = () => setRevealed(true);
    const events = ['pointerdown', 'keydown', 'wheel'];
    events.forEach((name) => window.addEventListener(name, enter, true));
    return () => events.forEach((name) => window.removeEventListener(name, enter, true));
  }, [revealed]);
  useEffect(() => {
    if (!ready || revealed) return;
    // A missing frame must never trap the player.
    const timer = setTimeout(() => setRevealed(true), still ? 0 : powerUp.end + 1800);
    return () => clearTimeout(timer);
  }, [ready, revealed, still]);
  // A slow computer gets the choice of the plain list instead of more waiting.
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setLate(true), Math.max(0, 6000 - (performance.now() - (nightStart() ?? performance.now()))));
    return () => clearTimeout(timer);
  }, [ready]);

  // The portal behind you opens onto Home, so Home gets ready once the street has settled.
  useEffect(() => {
    if (!ready || open) return;
    const warm = () => window.dispatchEvent(new Event('riftn:warm-home'));
    let idle = 0;
    const timer = setTimeout(() => { if ('requestIdleCallback' in window) idle = requestIdleCallback(warm, { timeout: 4000 }); else warm(); }, 1200);
    return () => { clearTimeout(timer); if (idle) cancelIdleCallback(idle); };
  }, [ready, open]);

  // The words stay put while the next ones are on their way.
  const [shown, setShown] = useState(-1);
  useEffect(() => { if (at !== null) setShown(at); }, [at]);
  nearby.current = at ?? -1;
  // On the way with the arrows they stay up, so a few taps skip a few games.
  const [bound, setBound] = useState<number | null>(null);
  useEffect(() => {
    if (bound === null || (at === bound && focused)) { setBound(null); return; }
    // Somebody who walks off instead gets the walking view back.
    const timer = setTimeout(() => setBound(null), 3200);
    return () => clearTimeout(timer);
  }, [at, bound, focused]);
  const front = bound ?? shown, last = places.length - 1;
  const place: ArcadePlace | undefined = places[front];
  const actions = ready && (bound !== null || (focused && at === shown)) && (!!place || front === HOME);
  // The start of the street has nothing to play, so the arrows go straight from the way home to the first game.
  const turnTo = (by: number) => {
    const next = front + by === -1 ? -1 + by : front + by;
    if (next < HOME || next > last) return;
    setBound(next);
    street.current?.walkTo(next);
  };
  const more = useMemo(() => place ? ([
    [place.manualHref, t('games.chestard.howTitle', { defaultValue: 'How to play' })],
    // The app has an online chess screen of its own.
    [open && place.id === 'kings-gambit' && '/arcade/kings-gambit/online', t('arcade.playOnline', 'Play online')],
    [!open && place.onlineHref, t('copy.339071395687', { defaultValue: 'Wager' })],
    [place.slowHref, t('games.chess.slowButton', { defaultValue: 'Days per move, vs a friend' })],
    [place.slowHref && `${place.slowHref}?play=computer`, t('games.chess.pickButton', { defaultValue: 'Pick your move, vs computer' })],
  ] as const).filter((entry): entry is readonly [string, string] => Boolean(entry[0])) : [], [open, place, t]);

  return createPortal(
    <section data-arcade-street data-keep-dark data-app={open ? '' : undefined} aria-label={t('arcade.title')}>
      {(!ready || !revealed) && <StreetLights />}
      <div ref={host} data-street-world data-ready={ready || undefined} data-revealed={revealed || undefined} aria-hidden="true" />
      {late && !revealed && <div data-street-late><Button type="button" variant="secondary" onClick={onList}>{t('arcade.allGames', 'All games')}</Button></div>}
      <div data-street-top>
        {onBack && <button type="button" data-street-icon onClick={onBack} aria-label={t('common.back', 'Back')}><Back /></button>}
        {!onBack && <button type="button" data-street-word data-home onClick={() => navigate('/app')} aria-label={t('nav.home')}><Home aria-hidden /><span>{t('nav.home')}</span></button>}
        <h1 className="sr-only">{t('arcade.title')}</h1>
        <button type="button" data-street-word data-search onClick={() => setFinding(true)} aria-label={t('arcade.find', 'Find a game')}><Search aria-hidden /><span>{t('arcade.find', 'Find a game')}</span></button>
        {children}
        {calm && (
          <button type="button" data-street-icon onClick={() => { chooseMotion(!moves); setMoves(!moves); }} aria-label={moves ? t('arcade.motionOff', 'Stop animations') : t('arcade.motionOn', 'Play animations')} title={moves ? t('arcade.motionOff', 'Stop animations') : t('arcade.motionOn', 'Play animations')}>
            {moves ? <Pause /> : <Play />}
          </button>
        )}
        {!open && document.fullscreenEnabled && (
          <button type="button" data-street-icon data-full onClick={() => void (full ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined)} aria-label={full ? t('calls.roomExitFullScreen', 'Exit full screen') : t('calls.roomFullScreen', 'Full screen')}>
            {full ? <ExitFullscreen /> : <Fullscreen />}
          </button>
        )}
      </div>
      <footer data-ready={ready && revealed || undefined} data-shown={ready && revealed && (actions || !moved) ? '' : undefined}>
        <StreetPad hold={(way, down) => street.current?.hold(way, down)} />
        {/* What a game is stands on its machine already. */}
        {place ? (
          <p aria-live="polite">
            <span className="sr-only">{`${place.title}. ${place.original ? 'Riftn Originals' : `${place.by} ${place.maker.name}`}. ${place.price ? `${place.price}. ` : ''}${place.line}`}</span>
            {place.id === SQUARE.slug && <SquareLine />}
          </p>
        ) : !open && front !== HOME && (
          <p data-for="mouse">{padded ? t('arcade.walkPad', 'Left stick walks, right stick looks. A plays, LB and RB change game, Start picks the buttons.') : t('arcade.walkMouse', 'Double-click the ground to move, or use WASD or the arrow keys. Drag to look around.')}</p>
        )}
        <StreetLook look={(x, y) => street.current?.look(x, y)} />
        {actions && <div data-street-actions>
          <button type="button" data-street-icon data-turn="back" disabled={front === HOME} aria-label={t('arcade.previousGame', 'Previous game')} onClick={() => turnTo(-1)}><Next aria-hidden /></button>
          {place ? (
            <button type="button" data-street-play disabled={place.soon} onClick={() => street.current ? street.current.enter(front) : go(place)}>
              {!place.soon && <Play aria-hidden />}<span>{place.action}</span>
            </button>
          ) : (
            <button type="button" data-street-play onClick={() => street.current ? street.current.enter(HOME) : onHome()}><Home aria-hidden /><span>{t('nav.home')}</span></button>
          )}
          <button type="button" data-street-icon data-turn="next" disabled={front === last} aria-label={t('arcade.nextGame', 'Next game')} onClick={() => turnTo(1)}><Next aria-hidden /></button>
        </div>}
        {actions && (front === HOME || more.length > 0) && <div data-street-extra>
          {front === HOME ? <button type="button" data-street-icon aria-label={scoreTitle} onClick={() => setScores('')}><Trophy aria-hidden /></button> : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild><button type="button" data-street-icon aria-label={t('arcade.moreWays', 'More ways to play')}><More /></button></DropdownMenuTrigger>
              <DropdownMenuContent align="end" side="top">
                {more.map(([href, words]) => <DropdownMenuItem key={href} onSelect={() => go(place!, href)}>{words}</DropdownMenuItem>)}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>}
      </footer>
      <FindOnStreet places={places} open={finding} onOpen={setFinding} onList={onList} onScores={() => {
        street.current?.walkTo(HOME);
        setScores('');
      }} onPick={(found) => street.current?.walkTo(places.indexOf(found))} />
      {(scored || inSight || scores !== null) && <Suspense fallback={null}>
        <ArcadeScores places={scorePlaces ?? places} selected={scores} select={setScores} wallet={wallet} person={onPlayer}
          inSight={inSight} narrow={narrow} page={page} paint={sign => street.current?.scores(sign)} />
      </Suspense>}
    </section>,
    document.body,
  );
}

/** "Make a game": a new prompt or a playable game somebody already has. */
export function MakeGame({ onSubmit, onBuild }: { onSubmit: () => void; onBuild?: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const words = t('arcade.makeGame', 'Make a game');
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" data-street-word data-make aria-label={words}><Add aria-hidden /><span>{words}</span></button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={onBuild ?? (() => navigate('/build?compose=request'))}>{t('arcade.buildGame', 'Build game')}</DropdownMenuItem>
        <DropdownMenuItem onSelect={onSubmit}>{t('copy.3bb8f2fe14a5', { defaultValue: 'Submit a game' })}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
