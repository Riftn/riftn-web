import type { StageDubRequest } from '@/lib/stage-recording-language';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { pickVoice, useSpeechVoices } from '@/hooks/dub-preference';
import { useVoiceDub } from '@/hooks/use-voice-dub';
import { useCachedDubAudio } from '@/hooks/use-cached-dub-audio';
import { useCachedVideoDub } from '@/hooks/use-cached-video-dub';
import type { TranscriptSegment } from '@/hooks/use-transcript';

/** Cached audio can play before a translated transcript is available. */
export function StageReplayDub({ audioRef, transcriptId, language, segments, request, onReady }: {
  audioRef: React.RefObject<HTMLAudioElement>;
  transcriptId: string;
  request?: StageDubRequest;
  language: string | null;
  segments: TranscriptSegment[] | null;
  onReady: (ready: boolean, failed?: boolean) => void;
}) {
  const { t } = useTranslation();
  const voices = useSpeechVoices();
  const voice = pickVoice(voices, language);
  const cached = useCachedVideoDub(transcriptId, language, !!language, {
    stage: true, request: segments?.length ? request : undefined,
  });
  const [deviceFailed, setDeviceFailed] = useState(false);
  const [audioFailed, setAudioFailed] = useState(false);
  useEffect(() => { setDeviceFailed(false); setAudioFailed(false); }, [transcriptId, language]);
  const url = language && !audioFailed ? cached?.audioUrl ?? null : null;
  useVoiceDub(audioRef, request && language && !url && !deviceFailed ? segments : null, voice, () => setDeviceFailed(true));
  useCachedDubAudio(audioRef, url, () => setAudioFailed(true));
  const ready = !language || !!url || !request || (!!segments?.length && !!voice && !deviceFailed);
  const failed = (audioFailed || ['failed', 'unavailable', 'too-long'].includes(cached?.status ?? '')) && (!voice || deviceFailed);
  useEffect(() => {
    onReady(ready, failed);
  }, [ready, failed, onReady]);
  if (!language) return null;
  return <p role="status" className="text-xs text-white/60">{t(ready ? 'dub.dubbed' : failed ? 'dub.noVoice' : 'dub.preparing')}</p>;
}
