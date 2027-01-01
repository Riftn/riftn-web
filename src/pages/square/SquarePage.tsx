import { createElement, useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { SEOHead } from '@/components/SEOHead';
import Back from '@/components/ui/cut-icons/back';
import Lie from '@/components/ui/cut-icons/lie';
import Mute from '@/components/ui/cut-icons/mute';
import Share from '@/components/ui/cut-icons/share';
import Shirt from '@/components/ui/cut-icons/shirt';
import Sit from '@/components/ui/cut-icons/sit';
import Stand from '@/components/ui/cut-icons/stand';
import Volume from '@/components/ui/cut-icons/volume';
import { VoiceMic } from '@/components/app/arcade/VoiceMic';
import { useAuth } from '@/contexts/AuthContext';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import { trackEvent } from '@/lib/analytics';
import { API_ORIGIN } from '@/lib/api/api-origin';
import { formatCount } from '@/lib/format-count';
import { gameVoice } from '@/lib/game-voice/game-voice';
import { listen } from './air';
import { Entrance } from './Entrance';
import { filmed, remember } from './film';
import { Gate, type Bound, type Now } from './Gate';
import { scene } from './season';
import { loudness, REACH, type Rest } from './ground';
import { HostPanel } from './HostPanel';
import { randomLook, wear } from './look';
import type { Thing } from './reach';
import { SquareChat } from './SquareChat';
import { SquareRadio } from './SquareRadio';
import { TipHat } from './TipHat';
import { stillUrl, useSquare, type Refusal } from './useSquare';
import { strollers } from './visitors';
import { overheads } from './tags';
import type { Walk } from './walk';
import { reactions, type Corner } from './wire';
import './square.css';

type Bridge = { postMessage: (message: string) => void };
/** How long someone's words stay over their head: long enough to read them all. */
const reading = (text: string) => Math.max(7000, 3000 + text.length * 70);
/** What the button does next, standing, sitting and lying, and its icon. */
const RESTS: Rest[] = [1, 2, 0], RESTING = [Sit, Lie, Stand];

export default function SquarePage() {
  const { t } = useTranslation(), go = useNavigate();
  const [params] = useSearchParams();
  const bridge = (window as Window & { ReactNativeWebView?: Bridge }).ReactNativeWebView, embedded = params.has('app') && !!bridge;
  const { walletAddress, isAuthenticated, openLoginModal } = useAuth(), kids = useKidsModeLock();
  const [inside, setInside] = useState(embedded), [passed, setPassed] = useState(embedded), [film, setFilm] = useState(filmed);
  /** Where they said they were going at the door, until they are there. */
  const bound = useRef<Bound>('in');
  const [near, setNear] = useState({ corner: -1, close: false, reach: false, act: '' as Thing | '', by: '' as Thing | '', rest: 0 as Rest });
  const [hosting, setHosting] = useState(-1);
  const [copied, setCopied] = useState(false);
  const [lost, setLost] = useState(false);
  const [quiet, setQuiet] = useState(() => { try { return localStorage.getItem('riftn.square.quiet') === '1'; } catch { return false; } });
  const [music, setMusic] = useState(() => { try { return localStorage.getItem('riftn.square.music') !== '0'; } catch { return true; } });
  // How much of the square has been fetched, from nought to one. Two means it is up.
  const [arrived, setArrived] = useState(0);
  const place = useRef<HTMLDivElement>(null), over = useRef<HTMLDivElement>(null), said = useRef(new Map<number, { text: string; until: number }>()), ear = useRef<HTMLVideoElement>(null), hush = useRef(quiet), away = useRef(Infinity);

  const mic = useRef<(corner: number) => void>(() => {}), opens = useRef<(thing: Thing) => boolean>(() => false);
  hush.current = quiet;

  const words = { happy: t('square.happyNewYear', 'Happy New Year'), free: t('square.free', 'Free corner'), host: t('square.stepUp', 'Tap the mic to host'), here: (count: number) => t('square.here', { defaultValue: '{{people}} here', people: formatCount(count) }) };
  const build = useCallback(async (corners: Corner[]): Promise<Walk> => {
    const { walkIn, loadSquare } = await import('./walk');
    const label = overheads(n => names.current.get(n) ?? '');
    const made = await walkIn(place.current!, {
      corners, words, load: loadSquare(setArrived),
      report: {
        near: (corner, distance, act, by, rest) => {
          away.current = distance;
          const next = { corner, close: distance < 8, reach: distance < REACH, act, by, rest };
          setNear(old => old.corner === next.corner && old.close === next.close && old.reach === next.reach && old.act === next.act && old.by === next.by && old.rest === next.rest ? old : next);
        },
        mic: corner => mic.current(corner), opens: thing => opens.current(thing), tags: tags => label(over.current, tags), failed: () => setLost(true), speed: speed => trackEvent('square_speed', speed), named: n => !/^Guest [0-9A-F]{4}$/.test(names.current.get(n) ?? ''),
        says: n => { const line = said.current.get(n); return line && line.until > performance.now() ? line.text : ''; },
      },
    });
    setArrived(2);
    return made;
    // The signs are painted once, in the language the page opened in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const square = useSquare({ on: inside && !kids, embedded, account: isAuthenticated ? walletAddress ?? '' : '', code: params.get('in'), build });
  const { state, halls, corners, walk, lines, pass, watch, unwatch, names, me } = square;
  const now = useQuery({ queryKey: ['square-now'], enabled: !inside, refetchInterval: 20_000, queryFn: async (): Promise<Now> => (await fetch(`${API_ORIGIN}/api/square`)).json() });
  // People who are on Riftn right now stroll about in here too.
  const online = useQuery({ queryKey: ['square-online'], enabled: state === 'in', refetchInterval: 30_000, queryFn: async (): Promise<number> => { const { observedVisitors, count } = await (await fetch(`${API_ORIGIN}/api/livechat/online`)).json(); return Number(observedVisitors ?? count) || 0; } });
  const strolling = strollers(online.data ?? 0, square.count);
  useEffect(() => { walk.current?.visitors(strolling); }, [strolling, walk, state]);
  const hall = near.corner >= 0 ? halls[near.corner] : null, broken = lost || square.failed;

  // Someone reading the door for a moment is probably coming in, so the square starts loading behind it.
  useEffect(() => {
    if (inside || kids || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const timer = setTimeout(() => void import('./walk').then(({ loadSquare }) => loadSquare()).catch(() => undefined), 1200);
    return () => clearTimeout(timer);
  }, [inside, kids]);
  // The words at the door go as somebody walks through it.
  useEffect(() => { const timer = setTimeout(setPassed, inside ? 450 : 0, inside); return () => clearTimeout(timer); }, [inside]);
  // Everyone's giants, as stills, wherever you stand.
  useEffect(() => { halls.forEach((one, i) => { if (one?.still) void walk.current?.stages[i]?.holo.still(stillUrl(one.still)); }); }, [halls, walk]);
  // Close to a corner its host moves and speaks.
  const tuned = near.reach && hall && hosting < 0 ? near.corner : -1, since = hall?.since;
  useEffect(() => {
    const element = ear.current, world = walk.current;
    if (tuned < 0 || !element || !world || state !== 'in') return;
    let off = () => {}, gone = false;
    void watch(tuned).then(reply => {
      if (gone || !('path' in reply) || !reply.path) return;
      const line = listen(reply.path, !!reply.picture, element, up => world.stages[tuned].holo.video(up && reply.picture ? element : null));
      off = line; world.hear(tuned, line.loudness);
    });
    const timer = setInterval(() => { element.volume = loudness(away.current, corners[tuned]?.s); element.muted = hush.current || element.volume === 0; }, 200);
    return () => { gone = true; clearInterval(timer); off(); world.hear(tuned, null); world.stages[tuned].holo.video(null); unwatch(); };
  }, [tuned, since, state, corners, watch, unwatch, walk]);
  // The evening goes quiet for a host, whose microphone would pick it up, and steps back for a listener.
  useEffect(() => { walk.current?.quiet(quiet || hosting >= 0); walk.current?.voice(tuned >= 0); }, [quiet, hosting, tuned, walk, arrived]);
  useEffect(() => { walk.current?.music(music); }, [music, walk, arrived]);
  // A host is already heard through their giant.
  useEffect(() => { if (hosting >= 0) void gameVoice.closeMic(); }, [hosting]);
  const hushed = () => { setQuiet(!quiet); try { localStorage.setItem('riftn.square.quiet', quiet ? '0' : '1'); } catch { /* a private window forgets it */ } };
  const tune = () => { setMusic(!music); try { localStorage.setItem('riftn.square.music', music ? '0' : '1'); } catch { /* a private window forgets it */ } };
  // A host stands with their giant; anyone else walks.
  const seat = pass?.corner ?? -1;
  useEffect(() => { walk.current?.host(seat); if (seat >= 0) setHosting(seat); }, [seat, walk, me.n]);
  // Several people can write between two drawings of the page.
  const heard = useRef<(typeof lines)[number]>(undefined);
  useEffect(() => {
    for (const line of lines.slice(heard.current ? lines.indexOf(heard.current) + 1 : 0)) {
      // Earlier lines are only for reading back.
      if (line.at) continue;
      walk.current?.talk(line.n, line.text.length);
      said.current.set(line.n, { text: line.text, until: performance.now() + reading(line.text) });
    }
    heard.current = lines[lines.length - 1];
    if (!lines.length) said.current.clear();
  }, [lines, walk]);

  const refused = (why: Refusal) => ({
    slow: t('square.slow', 'Give it a second, then try again'), refused: t('square.refused', 'That can’t be used here'), banned: t('square.banned', 'You can’t do that right now'),
    signin: t('square.signIn', 'Sign in to talk'), away: t('square.reconnecting', 'Reconnecting'), empty: t('square.empty', 'Write something first'),
    taken: t('square.taken', 'Someone else just took this corner'), full: t('square.full', 'The square is full right now'),
  })[why];
  const signIn = () => { if (embedded) bridge!.postMessage('hq:signin'); else openLoginModal(); };
  const leave = () => { if (embedded) bridge!.postMessage('hq:exit'); else if (inside) setInside(false); else if (history.length > 1) go(-1); else go('/app'); };
  const share = async () => {
    const url = `https://riftn.com/square${me.code && me.code !== '1' ? `?in=${me.code}` : ''}`;
    // The app has its own share sheet, and its web view has none.
    if (embedded) { bridge!.postMessage(`square:share:${url}`); return; }
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: t('square.title', 'Town Hall Square'), url });
      else { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(setCopied, 1800, false); }
    } catch { /* they closed the share sheet */ }
  };
  const push = (event: React.PointerEvent<HTMLButtonElement>) => {
    const pad = event.currentTarget, box = pad.getBoundingClientRect();
    if (event.type === 'pointerdown') pad.setPointerCapture(event.pointerId); else if (!pad.hasPointerCapture(event.pointerId)) return;
    const x = event.clientX - box.left - box.width / 2, y = event.clientY - box.top - box.height / 2, long = Math.max(38, Math.hypot(x, y));
    walk.current?.stick(x / long, y / long); pad.style.setProperty('--dx', `${34 * x / long}px`); pad.style.setProperty('--dy', `${34 * y / long}px`);
  };
  const rest = (event: React.PointerEvent<HTMLButtonElement>) => { walk.current?.stick(0, 0); event.currentTarget.style.removeProperty('--dx'); event.currentTarget.style.removeProperty('--dy'); };
  const title = t('square.title', 'Town Hall Square'), up = inside && !kids && arrived === 2 && state === 'in';
  // A tap on a microphone takes you to it and opens its corner, from anywhere in the square.
  mic.current = corner => {
    if (state !== 'in' || pass || halls[corner]) return;
    if (!me.signedIn) { signIn(); return; }
    if (near.corner !== corner || !near.close) walk.current?.visit(corner);
    setHosting(corner);
  };
  opens.current = thing => state === 'in' && hosting < 0 && (thing === 'radio' || !!square.tips?.to.includes(thing));
  const hold = (thing: Thing | '') => walk.current?.hold(thing);
  // Straight to the hall they were going to.
  useEffect(() => {
    const to = bound.current; if (!up || to === 'in') return; bound.current = 'in';
    const corner = halls.findIndex(one => one?.title === to.title && one.name === to.name); if (corner >= 0) walk.current?.visit(corner);
  }, [up, halls, walk]);

  return <div className="square" data-keep-dark="" data-scene={scene || undefined}>
    <SEOHead title={t('square.seoTitle', 'Town Hall Square: Walk In and Host in Live 3D | Riftn')}
      description={t('square.seoDescription', 'Walk into a live 3D square with up to 1,000 people. Step up to a corner, turn your camera on and host a town hall as a giant hologram.')}
      url="https://riftn.com/square" image="https://riftn.com/og/square.jpg?v=3" />
    <div className="square-world" ref={place} aria-hidden="true" />
    <Entrance film={film && !embedded && !kids} going={inside && !kids} up={up} />
    {inside && !kids && <div className="square-door" data-up={up || undefined} aria-hidden="true"><b><i style={{ transform: `scaleX(${Math.min(1, arrived)})` }} /></b></div>}
    <video ref={ear} playsInline autoPlay hidden />
    {(!inside || !passed || kids) && <Gate kids={kids} now={now.data} going={inside && !kids} film={film} copied={copied} onLeave={leave} onShare={() => void share()}
      onFilm={() => { remember(!film); setFilm(!film); }} onEnter={to => { bound.current = to; setInside(true); }} />}
    {inside && !kids && <>
      <div ref={over} className="square-tags" aria-hidden="true" hidden={state !== 'in'} />
      <header className="square-top">
        <button className="square-icon" aria-label={t('square.leave', 'Leave the square')} onClick={leave}><Back /></button>
        <p role="status">{broken ? t('square.no3d', 'This device can’t show the square') : state === 'moved' ? t('square.moved', 'You’re in the square on another screen')
          : state === 'full' ? refused('full') : state !== 'in' ? (walk.current ? refused('away') : t('square.loading', 'Walking in…')) : <><b>{title}</b>{words.here(square.count)}</>}</p>
        {state === 'in' && !broken && hosting < 0 && <VoiceMic className="square-icon" />}
        {state === 'in' && !broken && hosting < 0 && <button className="square-icon" aria-pressed={quiet} aria-label={quiet ? t('square.soundOn', 'Sound on') : t('square.soundOff', 'Sound off')} onClick={hushed}>{quiet ? <Mute /> : <Volume />}</button>}
        <button className="square-icon" aria-label={t('square.share', 'Share')} onClick={() => void share()}><Share /></button>
        {copied && <span role="status" className="square-copied">{t('square.copied', 'Link copied')}</span>}
      </header>
      {state === 'in' && !broken && hosting < 0 && halls.some(Boolean) && <nav className="square-halls" aria-label={t('square.now', 'Town halls on now')}>
        {halls.map((one, i) => one && <button key={i} aria-current={hall === one && near.reach} onClick={() => walk.current?.visit(i)}>
          <i style={{ background: corners[i]?.tint }} /><b dir="auto">{one.title}</b><span>{formatCount(one.here)}</span></button>)}
        {hall && near.close && me.staff && <button className="square-stop" onClick={() => void square.end(near.corner)}>{t('square.end', 'End')}</button>}
      </nav>}
      {state === 'in' && !broken && <>
        {hosting >= 0 ? <HostPanel key={hosting} corner={hosting} square={square} refused={refused} close={() => setHosting(-1)} />
          : near.act && near.act !== 'radio' ? <TipHat key={near.act} to={near.act} square={square} embedded={embedded} signIn={signIn} onOpen={() => hold(near.act)} />
            : near.close && !near.act && !hall && corners[near.corner] ? <button className="square-main square-offer" onClick={() => me.signedIn ? setHosting(near.corner) : signIn()}>{t('square.hostHere', 'Host a town hall here')}</button>
              : null}
        <SquareRadio walk={walk} ready={arrived === 2} on={music && !quiet} shown={near.act === 'radio' && hosting < 0} onSwitch={() => { if (quiet) hushed(); if (!quiet || !music) tune(); }} onClose={() => hold('')} />
        {/* A tap opens these. This is the same for a keyboard and a screen reader. */}
        {near.by && near.by !== near.act && hosting < 0 && <button className="square-main square-offer square-key" onClick={() => hold(near.by)}>{near.by === 'radio' ? t('square.changeMusic', 'Change the music') : near.by === 'fountain' ? t('square.wish', 'Make a wish') : t('square.tip', 'Leave a tip')}</button>}
        <SquareChat square={square} refused={refused} signIn={signIn} />
        <div className="square-feel" role="group" aria-label={t('square.react', 'React')}>
          {reactions.map(([name, face]) => <button key={name} aria-label={name} onClick={() => square.emote(name)}>{face}</button>)}
          {hosting < 0 && <button aria-label={[t('square.sit', 'Sit down'), t('square.lie', 'Lie down'), t('square.getUp', 'Get up')][near.rest]} onClick={() => walk.current?.rest(RESTS[near.rest])}>{createElement(RESTING[near.rest], { size: 22 })}</button>}
          <button className="square-dress" aria-label={t('square.dress', 'New look')} onClick={() => square.dress(wear(randomLook()))}><Shirt size={22} /><span>{t('square.dress', 'New look')}</span></button>
        </div>
        {hosting < 0 && <button className="square-stick" aria-label={t('square.move', 'Drag to look. Move with this stick, arrows or WASD')}
          onPointerDown={push} onPointerMove={push} onLostPointerCapture={rest}><span aria-hidden="true" /></button>}
      </>}
    </>}
  </div>;
}
