import { createElement, lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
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
import { Gate } from './Gate';
import { scene } from './season';
import { loudness, REACH, type Rest } from './ground';
import { HostPanel } from './HostPanel';
import { randomLook, wear } from './look';
import type { Thing } from './reach';
import { GroupAsk, WhoPanel, type Head } from './InPrivate';
import { SquareChat, type Call } from './SquareChat';
import { SquareRadio } from './SquareRadio';
import { TipHat } from './TipHat';
import { stillUrl, useSquare, type Refusal, type Someone } from './useSquare';
import { strollers } from './visitors';
import { overheads } from './tags';
import { HeadWords, overHeads, useTranslating } from './translate';
import type { Walk } from './walk';
import { isPrivate, lineIsMine, reactions, type Corner, type Line } from './wire';
import './square.css';

/** The requests people have put in, on the boards inside the Town Hall. */
const TownBoard = lazy(() => import('./TownBoard'));

type Bridge = { postMessage: (message: string) => void };
/** How long someone's words stay over their head: long enough to read them all. */
const reading = (text: string) => Math.max(7000, 3000 + text.length * 70);
/** What the button does next, standing, sitting and lying, and its icon. */
const RESTS: Rest[] = [1, 2, 0], RESTING = [Sit, Lie, Stand];

export default function SquarePage() {
  const { t } = useTranslation(), go = useNavigate();
  const [params] = useSearchParams();
  const bridge = (window as Window & { ReactNativeWebView?: Bridge }).ReactNativeWebView, embedded = params.has('app') && !!bridge;
  const { walletAddress, isAuthenticated, isLoading, openLoginModal } = useAuth(), kids = useKidsModeLock();
  // Everybody goes straight in, once the page is looked at: a tab left in the background would throw them out of the one they are in.
  const [seen, setSeen] = useState(() => embedded || !document.hidden), [settled, setSettled] = useState(embedded || !isLoading);
  const inside = seen && !kids;
  const [near, setNear] = useState({ corner: -1, close: false, reach: false, act: '' as Thing | '', by: '' as Thing | 'board' | '', rest: 0 as Rest, rides: false });
  const [hosting, setHosting] = useState(-1);
  /** Reading what people have asked for. */
  const [asking, setAsking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [lost, setLost] = useState(false);
  const [quiet, setQuiet] = useState(() => { try { return localStorage.getItem('riftn.square.quiet') === '1'; } catch { return false; } });
  const [music, setMusic] = useState(() => { try { return localStorage.getItem('riftn.square.music') !== '0'; } catch { return true; } });
  // How much of the square has been fetched, from nought to one. Two means it is up.
  const [arrived, setArrived] = useState(0);
  const place = useRef<HTMLDivElement>(null), over = useRef<HTMLDivElement>(null), said = useRef(new Map<number, { id: number; text: string; until: number; quiet: boolean }>()), ear = useRef<HTMLVideoElement>(null), hush = useRef(quiet), away = useRef(Infinity);

  /** Whoever you tapped, and who the chat was asked to open for. */
  const [who, setWho] = useState<Someone | null>(null), [call, setCall] = useState<Call>(), head = useRef<(at: Head) => void>(() => {});
  const mic = useRef<(corner: number) => void>(() => {}), opens = useRef<(thing: Thing) => boolean>(() => false);
  hush.current = quiet;

  const words = { happy: t('square.happyNewYear', 'Happy New Year'), free: t('square.free', 'Free corner'), stage: t('square.freeStage', 'Free stage'), host: t('square.stepUp', 'Tap the mic to host'), here: (count: number) => t('square.here', { defaultValue: '{{people}} here', people: formatCount(count) }) };
  const build = useCallback(async (corners: Corner[]): Promise<Walk> => {
    const { walkIn, loadSquare } = await import('./walk');
    const label = overheads(n => names.current.get(n) ?? '', n => !!said.current.get(n)?.quiet);
    const made = await walkIn(place.current!, {
      corners, words, load: loadSquare(setArrived),
      report: {
        near: (corner, distance, act, by, rest, rides) => {
          away.current = distance;
          const next = { corner, close: distance < 8, reach: distance < REACH, act, by, rest, rides };
          setNear(old => old.corner === next.corner && old.close === next.close && old.reach === next.reach && old.act === next.act && old.by === next.by && old.rest === next.rest && old.rides === next.rides ? old : next);
        },
        person: n => setWho(n ? { n, name: names.current.get(n) ?? '' } : null), head: at => head.current(at),
        mic: corner => mic.current(corner), board: () => setAsking(true), opens: thing => opens.current(thing), tags: tags => label(over.current, tags), failed: () => setLost(true), speed: speed => trackEvent('square_speed', speed), named: n => !/^Guest [0-9A-F]{4}$/.test(names.current.get(n) ?? ''),
        says: n => { const line = said.current.get(n); return line && line.until > performance.now() ? line.text : ''; },
      },
    });
    setArrived(2);
    return made;
    // The signs are painted once, in the language the page opened in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const square = useSquare({ on: inside && settled, embedded, account: isAuthenticated ? walletAddress ?? '' : '', code: params.get('in'), build });
  const { state, halls, corners, walk, lines, pass, watch, unwatch, names, me } = square;
  // People who are on Riftn right now stroll about in here too.
  const online = useQuery({ queryKey: ['square-online'], enabled: state === 'in', refetchInterval: 30_000, queryFn: async (): Promise<number> => { const { observedVisitors, count } = await (await fetch(`${API_ORIGIN}/api/livechat/online`)).json(); return Number(observedVisitors ?? count) || 0; } });
  const strolling = strollers(online.data ?? 0, square.count);
  useEffect(() => { walk.current?.visitors(strolling); }, [strolling, walk, state]);
  const hall = near.corner >= 0 ? halls[near.corner] : null, broken = lost || square.failed;

  useEffect(() => {
    if (seen) return;
    const look = () => { if (!document.hidden) setSeen(true); };
    document.addEventListener('visibilitychange', look); return () => document.removeEventListener('visibilitychange', look);
  }, [seen]);
  // Who you are comes first, or you would walk in twice: as a guest and then as yourself. Nobody waits long for it.
  useEffect(() => { if (settled) return; const timer = setTimeout(setSettled, isLoading ? 4000 : 0, true); return () => clearTimeout(timer); }, [settled, isLoading]);
  // The files don't wait for the server.
  useEffect(() => { if (inside) void import('./walk').then(({ loadSquare }) => loadSquare(setArrived)).catch(() => undefined); }, [inside]);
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
      const quiet = isPrivate(line);
      // Only you see that they are talking, so they don't move for it. Somebody who isn't in this square has no head here.
      if (quiet && !line.n) continue;
      if (!quiet) walk.current?.talk(line.n, line.text.length);
      said.current.set(line.n, { id: line.id, quiet, text: line.text, until: performance.now() + reading(line.text) });
    }
    heard.current = lines[lines.length - 1];
    if (!lines.length) said.current.clear();
  }, [lines, walk]);

  const translating = useTranslating(embedded ? bridge : undefined);
  const put = useCallback((line: Line, text: string) => {
    const up = said.current.get(line.n), now = performance.now();
    if (up?.id === line.id && up.text !== text && up.until > now) said.current.set(line.n, { ...up, text, until: Math.max(up.until, now + reading(text)) });
  }, []);

  const shut = useCallback(() => { walk.current?.pick(0); setWho(null); }, [walk]);
  const refused = (why: Refusal) => ({
    slow: t('square.slow', 'Give it a second, then try again'), refused: t('square.refused', 'That can’t be used here'), banned: t('square.banned', 'You can’t do that right now'),
    signin: t('square.signIn', 'Sign in to talk'), away: t('square.reconnecting', 'Reconnecting'), empty: t('square.empty', 'Write something first'),
    taken: t('square.taken', 'Someone else just took this corner'), full: t('square.full', 'The square is full right now'),
    gone: t('square.gone', 'They have moved on. Tap them again if you still see them'), closed: t('square.closed', 'They don’t take private messages from you'), asked: t('square.asked', 'You have just asked them'), member: t('square.member', 'They are in your group already'), crowded: t('square.crowded', 'That group is full'), reported: t('copy.76fc61b3541c', 'You have already reported this'),
  })[why];
  const signIn = () => { if (embedded) bridge!.postMessage('hq:signin'); else openLoginModal(); };
  const leave = () => { if (embedded) bridge!.postMessage('hq:exit'); else if (history.length > 1) go(-1); else go('/app'); };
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
  const title = t('square.title', 'Town Hall Square'), up = inside && arrived === 2 && state === 'in';
  // A tap on a microphone takes you to it and opens its corner, from anywhere in the square.
  mic.current = corner => {
    if (state !== 'in' || pass || halls[corner]) return;
    if (!me.signedIn) { signIn(); return; }
    if (near.corner !== corner || !near.close) walk.current?.visit(corner);
    setHosting(corner);
  };
  opens.current = thing => state === 'in' && hosting < 0 && (thing === 'radio' || (thing === 'scooters' ? !near.rides : !!square.tips?.to.includes(thing)));
  const ride = () => { walk.current?.ride(true); trackEvent('square_scooter', {}); };
  /** From a line of chat, for whoever can't tap the person or would have to look for them. */
  const named = (line: Line) => {
    if (lineIsMine(line, me.n)) return;
    // Numbers are used again, so an old line may mean somebody else by now.
    const here = names.current.get(line.n) === line.name; walk.current?.pick(here ? line.n : 0);
    setWho(here ? { n: line.n, name: line.name } : null);
  };
  const hold = (thing: Thing | '') => walk.current?.hold(thing);

  return <div className="square" data-keep-dark="" data-scene={scene || undefined}>
    <SEOHead title={t('square.seoTitle', 'Town Hall Square: Walk In and Host in Live 3D | Riftn')}
      description={t('square.seoDescription', 'Walk into a live 3D square with up to 1,000 people. Go inside the Town Hall, take a seat, or turn your camera on and host as a giant hologram.')}
      url="https://riftn.com/square" image="https://riftn.com/og/square.jpg?v=3" />
    <div className="square-world" ref={place} aria-hidden="true" />
    {kids ? <Gate onLeave={leave} /> : <Entrance arrived={arrived} up={up} stuck={broken || state === 'moved' || state === 'full'} />}
    <video ref={ear} playsInline autoPlay hidden />
    {inside && <>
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
      {(state === 'moved' || state === 'full') && !broken && <button className="square-main square-offer" onClick={square.again}>{t('common.tryAgain', 'Try again')}</button>}
      {state === 'in' && !broken && <>
        {hosting >= 0 ? <HostPanel key={hosting} corner={hosting} square={square} refused={refused} close={() => setHosting(-1)} />
          : near.act === 'scooters' ? <button className="square-main square-offer" onClick={ride}>{t('square.ride', 'Ride a scooter')}</button>
            : near.act && near.act !== 'radio' ? <TipHat key={near.act} to={near.act} square={square} embedded={embedded} signIn={signIn} onOpen={() => hold(near.act)} />
            : near.close && !near.act && !hall && corners[near.corner] ? <button className="square-main square-offer" onClick={() => me.signedIn ? setHosting(near.corner) : signIn()}>{t('square.hostHere', 'Host a town hall here')}</button>
              : null}
        <SquareRadio walk={walk} ready={arrived === 2} on={music && !quiet} shown={near.act === 'radio' && hosting < 0} onSwitch={() => { if (quiet) hushed(); if (!quiet || !music) tune(); }} onClose={() => hold('')} />
        {/* A tap opens these. This is the same for a keyboard and a screen reader. */}
        {near.by && near.by !== near.act && !asking && hosting < 0 && <button className={`square-main square-offer${near.by === 'board' ? '' : ' square-key'}`} onClick={() => { if (near.by === 'board') setAsking(true); else if (near.by === 'scooters') ride(); else hold(near.by as Thing); }}>{near.by === 'board' ? t('square.boardOpen', 'See what people asked for') : near.by === 'scooters' ? t('square.ride', 'Ride a scooter') : near.by === 'radio' ? t('square.changeMusic', 'Change the music') : near.by === 'fountain' ? t('square.wish', 'Make a wish') : t('square.tip', 'Leave a tip')}</button>}
        {corners.length > 8 && <Suspense fallback={null}><TownBoard walk={walk} embedded={embedded} open={asking && hosting < 0} signIn={signIn} onClose={() => setAsking(false)} /></Suspense>}
        {who && hosting < 0 && <WhoPanel key={who.n} who={who} head={head} square={square} refused={refused} signIn={signIn} onWhisper={one => setCall({ who: one })} onClose={shut} />}
        {square.invited[0] && <GroupAsk key={square.invited[0].id} from={square.invited[0]} square={square} refused={refused} onJoined={() => setCall({})} />}
        {translating.offered && overHeads(lines.filter(line => !isPrivate(line)), line => lineIsMine(line, me.n)).map(line => <HeadWords key={line.id} line={line} auto={translating.auto} put={put} />)}
        <SquareChat square={square} refused={refused} signIn={signIn} call={call} onName={named} translating={translating} />
        <div className="square-feel" role="group" aria-label={t('square.react', 'React')}>
          {reactions.map(([name, face]) => <button key={name} aria-label={name} onClick={() => square.emote(name)}>{face}</button>)}
          {hosting < 0 && <button aria-label={near.rides ? t('square.getOff', 'Get off the scooter') : [t('square.sit', 'Sit down'), t('square.lie', 'Lie down'), t('square.getUp', 'Get up')][near.rest]} onClick={() => near.rides ? walk.current?.ride(false) : walk.current?.rest(RESTS[near.rest])}>{createElement(near.rides ? Stand : RESTING[near.rest], { size: 22 })}</button>}
          <button className="square-dress" aria-label={t('square.dress', 'New look')} onClick={() => square.dress(wear(randomLook()))}><Shirt size={22} /><span>{t('square.dress', 'New look')}</span></button>
        </div>
        {hosting < 0 && <button className="square-stick" aria-label={t('square.move', 'Drag to look. Move with this stick, arrows or WASD')}
          onPointerDown={push} onPointerMove={push} onLostPointerCapture={rest}><span aria-hidden="true" /></button>}
      </>}
    </>}
  </div>;
}
