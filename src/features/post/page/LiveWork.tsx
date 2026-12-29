/** The work areas for a livestream and a stage. */
import { GrowingTextarea } from '@/components/ui/growing-field';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Video from '@/components/ui/cut-icons/video';
import VideoOff from '@/components/ui/cut-icons/video-off';
import Mic from '@/components/ui/cut-icons/mic';
import MicOff from '@/components/ui/cut-icons/mic-off';
import Add from '@/components/ui/cut-icons/add';
import Upload from '@/components/ui/cut-icons/upload';
import { LiveMicBars } from '@/components/app/audio/LiveMicBars';
import { ScreenShare, ScreenShareOff } from 'lucide-react';
import { canShareScreen } from '@/lib/livepeer/display-capture';
import { withDevice } from '../lib/live-devices';
import type { LiveDevices, MediaFile } from '../types';
import { SlotHost } from './slots';
import { useComposerActions } from './ComposerActions';

/**
 * Camera and mic, on for a look before anyone else sees them. It never asks on
 * its own: it starts by itself only where the browser already said yes, and
 * hands the devices back as soon as `on` drops, so the broadcast can take them.
 */
function usePreview(camera: boolean, mic: boolean, on: boolean) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [wanted, setWanted] = useState(false);
  const [refused, setRefused] = useState(false);
  useEffect(() => {
    let alive = true;
    void Promise.all((camera ? ['camera', 'microphone'] : ['microphone']).map((name) => navigator.permissions?.query({ name: name as PermissionName })))
      .then((all) => { if (alive && all.every((p) => p?.state === 'granted')) setWanted(true); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [camera]);
  useEffect(() => {
    if (!on || !wanted || (!camera && !mic) || !navigator.mediaDevices?.getUserMedia) { setStream(null); return; }
    let live: MediaStream | null = null;
    let alive = true;
    navigator.mediaDevices.getUserMedia({ video: camera ? { width: { ideal: 1280 }, height: { ideal: 720 } } : false, audio: mic })
      .then((s) => {
        if (!alive) { s.getTracks().forEach((track) => track.stop()); return; }
        live = s;
        setRefused(false);
        setStream(s);
      })
      .catch(() => { if (alive) { setRefused(true); setWanted(false); } });
    return () => { alive = false; live?.getTracks().forEach((track) => track.stop()); };
  }, [camera, mic, on, wanted]);
  return { stream, refused, start: useCallback(() => setWanted(true), []) };
}

export function LiveWork({ devices, onDevices, title, onTitle, onAir, scheduled }: {
  devices: LiveDevices; onDevices: (devices: LiveDevices) => void; title: string; onTitle: (title: string) => void; onAir: boolean; scheduled: React.ReactNode;
}) {
  const { t } = useTranslation();
  const { stream, refused, start } = usePreview(devices.camera, devices.mic, !onAir);
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => { if (video.current) video.current.srcObject = stream; }, [stream]);
  const showing = !!stream && devices.camera;
  return (
    <>
      <div className="cp-media cp-live" data-keep-dark>
        <video ref={video} autoPlay muted playsInline hidden={!showing} />
        {showing ? <b className="cp-live-note">{t('createPage.live.onlyYou', { defaultValue: 'Only you can see this' })}</b> : (
          <div className="cp-live-off">
            {devices.screen ? <ScreenShare /> : <VideoOff />}
            <b>{refused ? t('createPage.live.blocked', { defaultValue: 'Your browser is blocking the camera' }) : devices.screen ? t('goLive.sourceScreen', { defaultValue: 'Screen' }) : devices.camera ? t('createPage.live.check', { defaultValue: 'Check your camera and mic first' }) : devices.mic ? t('createPage.live.cameraOff', { defaultValue: 'Camera off, mic only' }) : t('goLive.selectDevice', { defaultValue: 'Choose a camera or microphone to go live.' })}</b>
            {!devices.screen && <button type="button" className="cp-btn" data-solid="" data-contrast-solid="" onClick={() => { if (!devices.camera) onDevices(withDevice(devices, 'camera', true)); start(); }}>{t('createPage.live.turnOn', { defaultValue: 'Turn on camera' })}</button>}
            {!refused && <span>{devices.screen ? t('goLive.screenPickHint', { defaultValue: "You'll pick the screen, window or tab next. Then it goes live with your selected audio." }) : t('createPage.live.private', { defaultValue: 'Nobody sees it until you go live.' })}</span>}
          </div>
        )}
        <div className="cp-media-bar">
          <button type="button" className="cp-media-tool" aria-pressed={devices.camera} onClick={() => onDevices(withDevice(devices, 'camera', !devices.camera))}>{devices.camera ? <Video /> : <VideoOff />}{t('goLive.sourceCamera', { defaultValue: 'Camera' })}</button>
          <button type="button" className="cp-media-tool" aria-pressed={devices.mic} onClick={() => onDevices({ ...devices, mic: !devices.mic })}>{devices.mic ? <Mic /> : <MicOff />}{t('goLive.microphone', { defaultValue: 'Microphone' })}</button>
          {canShareScreen && <button type="button" className="cp-media-tool" aria-pressed={!!devices.screen} onClick={() => onDevices(withDevice(devices, 'screen', !devices.screen))}>{devices.screen ? <ScreenShare /> : <ScreenShareOff />}{t('goLive.sourceScreen', { defaultValue: 'Screen' })}</button>}
          {stream && devices.mic && <LiveMicBars stream={stream} className="cp-live-bars" />}
          <span className="cp-media-end"><SlotHost name="studio" className="cp-live-studio" /></span>
        </div>
      </div>
      <input className="cp-h2" data-post-title value={title} maxLength={140} onChange={(e) => onTitle(e.target.value)} placeholder={t('createPage.live.title', { defaultValue: 'Name your live' })} aria-label={t('createPage.live.title', { defaultValue: 'Name your live' })} />
      <SlotHost name="timing" />
      {scheduled}
    </>
  );
}

const SEATS = 6;

export function StageWork({ title, onTitle, name, avatar, cover, onAir }: {
  title: string; onTitle: (title: string) => void; name: string; avatar: string | null; cover: MediaFile | undefined; onAir: boolean;
}) {
  const { t } = useTranslation();
  const { stream, refused, start } = usePreview(false, true, !onAir);
  return (
    <>
      <div className="cp-media cp-stage" data-keep-dark>
        {cover && <img src={cover.preview} alt="" className="cp-hero-blur" />}
        <GrowingTextarea rows={1} className="cp-stage-title" data-post-title value={title} maxLength={140} max={228} onValue={(words) => onTitle(words.replace(/\n/g, ' '))} placeholder={t('createPage.stage.title', { defaultValue: 'What will you talk about?' })} aria-label={t('createPage.stage.title', { defaultValue: 'What will you talk about?' })} />
        <div className="cp-stage-host">
          <span>{avatar ? <img src={avatar} alt="" /> : <b>{name.charAt(0).toUpperCase()}</b>}</span>
          <b>{name}</b>
          <i>{t('createPage.stage.host', { defaultValue: 'Host' })}</i>
        </div>
        <div className="cp-stage-seats" aria-hidden>
          {Array.from({ length: SEATS }, (_, i) => <span key={i}><i><Add /></i>{t('createPage.stage.seat', { defaultValue: 'Open seat' })}</span>)}
        </div>
      </div>
      <SlotHost name="timing" />
      <div className="cp-field cp-mic">
        <Mic />
        <span><b>{t('goLive.microphone', { defaultValue: 'Microphone' })}</b>
          <i>{refused ? t('createPage.stage.blocked', { defaultValue: 'Your browser is blocking the mic' }) : stream ? t('createPage.stage.say', { defaultValue: 'Say something to test it' }) : t('createPage.stage.only', { defaultValue: 'Only you hear the test' })}</i></span>
        {stream ? <LiveMicBars stream={stream} className="cp-mic-bars" /> : <button type="button" className="cp-btn cp-small" onClick={start}>{t('createPage.stage.test', { defaultValue: 'Test your mic' })}</button>}
      </div>
    </>
  );
}

/** The picture people see before a live or stage starts. */
export function CoverCard({ cover, onPick, onRemove, stage }: { cover: MediaFile | undefined; onPick: () => void; onRemove: () => void; stage: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="cp-cover-card">
      <button type="button" className={cover ? 'cp-media' : 'cp-drop'} onClick={onPick} aria-label={cover ? t('articles.changeCover', 'Change cover') : t('createPage.cover.add', { defaultValue: 'Add a cover' })}>
        {cover ? <img src={cover.type === 'video' ? cover.thumbnail : cover.preview} alt="" /> : <Upload />}
      </button>
      <div>
        <b>{t('createPage.cover.title', { defaultValue: 'Cover' })}</b>
        <i>{stage ? t('createPage.cover.stage', { defaultValue: 'Shown on your stage' }) : t('createPage.cover.live', { defaultValue: 'Shown until you go live' })}</i>
        <span>
          <button type="button" className="cp-link" onClick={onPick}>{cover ? t('createPage.change', { defaultValue: 'Change' }) : t('createPage.upload', { defaultValue: 'Upload' })}</button>
          {cover && <button type="button" className="cp-link" onClick={onRemove}>{t('createPage.remove', { defaultValue: 'Remove' })}</button>}
        </span>
      </div>
    </div>
  );
}
