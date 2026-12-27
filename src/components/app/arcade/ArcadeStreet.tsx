import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useReducedMotion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import Add from '@/components/ui/cut-icons/add';
import Back from '@/components/ui/cut-icons/back';
import More from '@/components/ui/cut-icons/more';
import Next from '@/components/ui/cut-icons/next';
import Play from '@/components/ui/cut-icons/play';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useNarrowSidebar } from '@/contexts/SidebarCollapseContext';
import { useSquareNow } from '@/hooks/use-square-now';
import { formatCount } from '@/lib/format-count';
import { profilePath } from '@/lib/profile-path';
import { StreetStill, useEdges } from './ArcadeNight';
import { SQUARE, type ArcadePlace } from './arcade-places';
import { remember, remembered, streetStill } from './arcade-view';
import { openStreet, type Street } from './street/world';
import './arcade-street.css';

/** The words over the town hall: how many are in there, and who is speaking. */
function SquareLine({ line }: { line: string }) {
  const { t } = useTranslation();
  const { now } = useSquareNow();
  const hall = now?.halls[0];
  return <>{now?.people ? [t('square.here', { defaultValue: '{{people}} here', people: formatCount(now.people) }), hall && `${hall.name}: ${hall.title}`].filter(Boolean).join(' · ') : line}</>;
}

interface ArcadeStreetProps {
  places: ArcadePlace[];
  /** 3D is not possible here after all. */
  onFailed: () => void;
  onList: () => void;
  onBack?: () => void;
  onReady?: () => void;
  /** Set inside the app, which opens games and people on its own screens. */
  open?: (what: 'game' | 'person', place: ArcadePlace, href: string) => void;
  /** "Make a game" and its menu. */
  children?: ReactNode;
}

export default function ArcadeStreet({ places, onFailed, onList, onBack, onReady, open, children }: ArcadeStreetProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const still = Boolean(useReducedMotion());
  useNarrowSidebar();
  const edges = useEdges();
  const host = useRef<HTMLDivElement>(null), street = useRef<Street | null>(null);
  const [ready, setReady] = useState(false);
  const [at, setAt] = useState<number | null>(null);
  const [narrow, setNarrow] = useState(() => window.innerWidth / window.innerHeight < 0.85);
  // A phone may take the graphics card away from a page in the background: the street is built again on the way back.
  const [built, setBuilt] = useState(0);
  const lostAt = useRef(-Infinity);
  const ids = places.map((place) => place.id).join();
  const latest = useRef({ places, onReady, onFailed });
  latest.current = { places, onReady, onFailed };

  const go = (place: ArcadePlace, href = place.href) => {
    remember(place.id);
    if (open) open('game', place, href);
    else navigate(href, { state: { from: 'arcade' } });
  };
  const visit = (place: ArcadePlace) => {
    remember(place.id);
    const { username, profileUrl } = place.maker;
    if (open) open('person', place, username ? profilePath(username) : profileUrl ?? '');
    else if (username) navigate(profilePath(username));
    else if (profileUrl) window.open(profileUrl, '_blank', 'noopener,noreferrer');
  };
  const act = useRef({ go, visit });
  act.current = { go, visit };

  useEffect(() => {
    const turned = () => setNarrow(window.innerWidth / window.innerHeight < 0.85);
    window.addEventListener('resize', turned);
    return () => window.removeEventListener('resize', turned);
  }, []);

  // The street is built once for the games that are on it, and again only when those change or the phone is turned.
  useEffect(() => {
    let gone = false;
    setReady(false);
    const now = () => latest.current.places;
    // Signs are painted, so their letters have to be here first.
    void Promise.all(['600 40px Manrope', '700 40px Manrope', '400 40px Manrope'].map((face) => document.fonts?.load(face))).catch(() => undefined).then(() => {
      if (gone || !host.current) return;
      try {
        street.current = openStreet(host.current, now(), now().findIndex((place) => place.id === remembered()), still, {
          at: (index) => { setAt(index); if (index !== null) remember(now()[index]?.id ?? ''); },
          enter: (index) => act.current.go(now()[index]),
          maker: (index) => act.current.visit(now()[index]),
          ready: () => { setReady(true); latest.current.onReady?.(); },
          failed: () => {
            const now = performance.now(), again = now - lostAt.current > 10_000;
            lostAt.current = now;
            if (!again) { latest.current.onFailed(); return; }
            const rebuild = () => { if (document.hidden) return; document.removeEventListener('visibilitychange', rebuild); if (!gone) setBuilt((times) => times + 1); };
            document.addEventListener('visibilitychange', rebuild);
            rebuild();
          },
        });
      } catch { latest.current.onFailed(); }
    });
    return () => { gone = true; street.current?.close(); street.current = null; };
  }, [built, ids, narrow, still]);
  useEffect(() => { street.current?.repaint(places); }, [places]);
  // Back again: from a page that had not opened yet, or from the app's own game screen.
  useEffect(() => {
    const outside = () => street.current?.outside();
    window.addEventListener('arcade:outside', outside);
    window.addEventListener('popstate', outside);
    return () => { window.removeEventListener('arcade:outside', outside); window.removeEventListener('popstate', outside); };
  }, []);

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('[role="dialog"], [role="menu"]')) return;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      const walk: Record<string, () => void> = {
        ArrowUp: () => street.current?.step(1), ArrowRight: () => street.current?.step(1), PageDown: () => street.current?.step(1),
        ArrowDown: () => street.current?.step(-1), ArrowLeft: () => street.current?.step(-1), PageUp: () => street.current?.step(-1),
        Home: () => street.current?.walkTo(-1), End: () => street.current?.walkTo(latest.current.places.length - 1),
      };
      if (!walk[event.key]) return;
      event.preventDefault();
      walk[event.key]();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  // The picture of the first view goes once the street has faded in over it.
  const [unlit, setUnlit] = useState(streetStill);
  useEffect(() => {
    if (!ready || !unlit) return;
    const timer = setTimeout(() => setUnlit(undefined), 600);
    return () => clearTimeout(timer);
  }, [ready, unlit]);

  // The words stay put while the next ones are on their way.
  const [shown, setShown] = useState(-1);
  useEffect(() => { if (at !== null) setShown(at); }, [at]);
  const place: ArcadePlace | undefined = places[shown];
  const more = useMemo(() => place ? ([
    [place.manualHref, t('games.chestard.howTitle', { defaultValue: 'How to play' })],
    // The app has an online chess screen of its own.
    [open && place.id === 'kings-gambit' && '/arcade/kings-gambit/online', t('arcade.playOnline', 'Play online')],
    [!open && place.onlineHref, t('copy.339071395687', { defaultValue: 'Wager' })],
    [place.slowHref, t('games.chess.slowButton', { defaultValue: 'Days per move, vs a friend' })],
    [place.slowHref && `${place.slowHref}?play=computer`, t('games.chess.pickButton', { defaultValue: 'Pick your move, vs computer' })],
  ] as const).filter((entry): entry is readonly [string, string] => Boolean(entry[0])) : [], [open, place, t]);

  return createPortal(
    <section data-arcade-street data-keep-dark data-app={open ? '' : undefined} aria-label={t('arcade.title')} style={edges}>
      <StreetStill src={unlit} />
      <div ref={host} data-street-world data-ready={ready || undefined} aria-hidden="true" />
      <div data-street-top>
        {onBack && <button type="button" data-street-icon onClick={onBack} aria-label={t('common.back', 'Back')}><Back /></button>}
        <h1>{t('arcade.title')}</h1>
        <button type="button" data-street-word onClick={onList}>{t('arcade.allGames', 'All games')}</button>
        {children}
      </div>
      <footer data-shown={at !== null && ready ? '' : undefined}>
        {place ? (
          <p aria-live="polite">
            <span className="sr-only">{`${place.title}, ${place.maker.name}. `}</span>
            {place.id === SQUARE.slug ? <SquareLine line={place.line} /> : place.line}
          </p>
        ) : (
          <p>
            <span data-for="touch">{t('arcade.walkTouch', 'Swipe up to walk. Tap a building to go to it.')}</span>
            <span data-for="mouse">{t('arcade.walkMouse', 'Scroll to walk. Click a building to go to it.')}</span>
          </p>
        )}
        <div>
          <button type="button" data-street-icon disabled={shown < 0} onClick={() => street.current?.step(-1)} aria-label={t('arcade.previousGame', 'Previous game')}><Next className="-scale-x-100" /></button>
          {place ? (
            <button type="button" data-street-play onClick={() => street.current ? street.current.enter(shown) : go(place)}>
              <Play aria-hidden /><span>{place.action}</span>
            </button>
          ) : (
            <button type="button" data-street-play onClick={() => street.current?.step(1)}><span>{t('arcade.startWalking', 'Start walking')}</span></button>
          )}
          {more.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild><button type="button" data-street-icon aria-label={t('arcade.moreWays', 'More ways to play')}><More /></button></DropdownMenuTrigger>
              <DropdownMenuContent align="end" side="top">
                {more.map(([href, words]) => <DropdownMenuItem key={href} onSelect={() => go(place!, href)}>{words}</DropdownMenuItem>)}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <button type="button" data-street-icon disabled={shown >= places.length - 1} onClick={() => street.current?.step(1)} aria-label={t('arcade.nextGame', 'Next game')}><Next /></button>
        </div>
      </footer>
    </section>,
    document.body,
  );
}

/** "Make a game": the studio, or a game somebody already has. */
export function MakeGame({ onSubmit }: { onSubmit: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const words = t('arcade.makeGame', 'Make a game');
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" data-street-word data-make aria-label={words}><Add aria-hidden /><span>{words}</span></button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => navigate('/builder/games')}>Game Studio</DropdownMenuItem>
        <DropdownMenuItem onSelect={onSubmit}>{t('copy.3bb8f2fe14a5', { defaultValue: 'Submit a game' })}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
