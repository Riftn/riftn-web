import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import Close from '@/components/ui/cut-icons/close';
import Mic from '@/components/ui/cut-icons/mic';
import MicOff from '@/components/ui/cut-icons/mic-off';
import Refresh from '@/components/ui/cut-icons/refresh';
import { goOnAir } from './air';
import { openHoloCamera, type HoloCamera } from './camera';
import type { Refusal, SquareLine } from './useSquare';

type Trouble = Refusal | 'camera' | 'blocked';
const STILL_EVERY = 8000;

/** Turns a camera on, shows how the hologram will look, and puts it on air at a corner. */
export function HostPanel({ corner, square, refused, close }: { corner: number; square: SquareLine; refused: (why: Refusal) => string; close: () => void }) {
  const { t } = useTranslation();
  const { pass, host, end, still, walk } = square, here = square.halls[corner]?.here ?? 0;
  const [camera, setCamera] = useState<HoloCamera | null>(null);
  const [title, setTitle] = useState('');
  const [trouble, setTrouble] = useState<Trouble>();
  const [busy, setBusy] = useState(false);
  const [mic, setMic] = useState(true);
  const [back, setBack] = useState(false);
  const [up, setUp] = useState(false);
  const [alone, setAlone] = useState(false);
  const [facing, setFacing] = useState(false);
  const mirror = useRef<HTMLDivElement>(null);
  const live = !!pass;

  useEffect(() => {
    let gone = false, opened: HoloCamera | undefined;
    openHoloCamera().then(next => { if (gone) next.stop(); else { opened = next; setCamera(next); } })
      .catch((error: Error) => { if (!gone) setTrouble(error?.name === 'NotAllowedError' ? 'blocked' : 'camera'); });
    return () => { gone = true; opened?.stop(); };
  }, []);
  useEffect(() => {
    const frame = mirror.current;
    if (!camera || !frame) return;
    frame.append(camera.canvas);
    const timer = setInterval(() => setAlone(!camera.seen), 1500);
    return () => { clearInterval(timer); camera.canvas.remove(); };
  }, [camera]);
  useEffect(() => {
    if (!camera || !pass) return;
    const off = goOnAir(pass, camera.video, camera.audio, setUp), world = walk.current; world?.hear(pass.corner, off.loudness);
    const send = () => void camera.still().then(jpeg => { if (jpeg) still(jpeg); });
    send();
    const timer = setInterval(send, STILL_EVERY);
    return () => { clearInterval(timer); off(); world?.hear(pass.corner, null); setUp(false); };
  }, [camera, pass, still, walk]);

  // Your own giant moves as you do, drawn from the camera itself and not from what comes back.
  useEffect(() => {
    const world = walk.current;
    if (!camera || !live || !world) return;
    world.stages[corner]?.holo.video(camera.canvas);
    return () => world.stages[corner]?.holo.video(null);
  }, [camera, live, corner, walk]);

  const start = async (event: FormEvent) => {
    event.preventDefault();
    const name = title.trim();
    if (!name || busy || !camera) return;
    setBusy(true); setTrouble(undefined);
    const { error } = await host(corner, name);
    setBusy(false);
    if (error) setTrouble(error);
  };
  const stop = async () => { await end(corner); close(); };
  const words = trouble === 'blocked' ? t('square.cameraBlocked', 'Allow the camera and microphone for this page, then try again')
    : trouble === 'camera' ? t('square.cameraFailed', 'Your camera could not start. Close other apps using it and try again') : trouble && refused(trouble);

  return <section className="square-panel square-host" data-live={live || undefined} aria-label={t('square.host', 'Host a town hall')}>
    <header><h2>{live ? pass.title : t('square.host', 'Host a town hall')}</h2>
      {!live && <button className="square-icon" aria-label={t('common.close', 'Close')} onClick={close}><Close /></button>}</header>
    <div className="square-mirror" style={{ '--tint': square.corners[corner]?.tint } as CSSProperties} ref={mirror} data-ready={!!camera || undefined} data-back={back || undefined}>
      {!camera && !trouble && <p role="status">{t('square.cameraStarting', 'Starting your camera…')}</p>}
      {camera && alone && <p role="status">{t('square.stepIn', 'Step into the picture')}</p>}
    </div>
    {live && <p role="status">{up ? t('square.onAir', { defaultValue: 'You are live · {{people}} here', people: here }) : t('square.goingLive', 'Going live…')}</p>}
    {!live && <p>{t('square.private', 'Only you are shown. The room behind you never leaves your device.')}</p>}
    {words && <p role="alert">{words}</p>}
    {live ? <div className="square-row">
      <button className="square-look" aria-pressed={facing} onClick={() => { walk.current?.face(!facing); setFacing(!facing); }}>{facing ? t('square.faceCrowd', 'See your crowd') : t('square.faceSelf', 'See yourself')}</button>
      <button aria-pressed={!mic} onClick={() => { camera?.mic(!mic); setMic(!mic); }}>{mic ? <Mic /> : <MicOff />}{mic ? t('square.mute', 'Mute') : t('square.unmute', 'Unmute')}</button>
      {matchMedia('(pointer: coarse)').matches && <button onClick={() => { setBack(!back); camera?.flip(back ? 'user' : 'environment').catch(() => setTrouble('camera')); }}><Refresh />{t('square.flip', 'Flip')}</button>}
      <button className="square-stop" onClick={() => void stop()}>{t('square.end', 'End')}</button>
    </div> : <form onSubmit={start}>
      <input value={title} onChange={event => setTitle(event.target.value)} maxLength={48} enterKeyHint="go" autoComplete="off"
        placeholder={t('square.titleHint', 'What is it about?')} aria-label={t('square.titleHint', 'What is it about?')} />
      <button className="square-main" disabled={!camera || !title.trim() || busy}>{busy ? t('square.goingLive', 'Going live…') : t('square.goLive', 'Go live')}</button>
    </form>}
  </section>;
}
