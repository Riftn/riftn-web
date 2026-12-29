import { render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
const { state, pause, resume, ready, lookup, speak } = vi.hoisted(() => {
  const state = { spaceId: 'source-order', paused: false, loading: true };
  return { state, pause: vi.fn(() => { state.paused = true; }), resume: vi.fn(), ready: { value: false }, lookup: vi.fn(), speak: vi.fn() };
});
vi.mock('@/lib/stage-playback', () => ({
  useStagePlayback: () => state, getStagePlaybackState: () => state,
  getStageRecordingElement: () => null, pauseStageRecording: pause, resumeStageRecording: resume,
}));
vi.mock('@/hooks/use-transcript', () => ({
  useTranscript: () => ({ transcript: { id: 'transcript', source_ref: state.spaceId, source_kind: 'stage', source_lang: 'en', status: 'ready' } }),
  useTranscriptTranslation: () => ({ translation: { status: 'ready', segments: ready.value ? [{ start: 0, end: 1, text: 'Hola' }] : [] }, isLoading: false, isError: false }),
}));
vi.mock('@/hooks/use-cached-video-dub', () => ({ useCachedVideoDub: lookup }));
vi.mock('@/hooks/use-cached-dub-audio', () => ({ useCachedDubAudio: vi.fn() }));
vi.mock('@/hooks/dub-preference', () => ({ useSpeechVoices: () => [], pickVoice: () => ({}) }));
vi.mock('@/hooks/use-voice-dub', () => ({ useVoiceDub: speak }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
import { StageRecordingDubEngine } from '@/components/app/stages/StageRecordingDubEngine';
import { getStageRecordingLanguage, requestStageRecordingDub, setStageRecordingLanguage } from '@/lib/stage-recording-language';

it('holds a ready dub until recording conversion has supplied the source', () => {
  state.spaceId = 'source-order';
  state.loading = true;
  state.paused = false;
  ready.value = false;
  requestStageRecordingDub(state.spaceId, 'es');
  const view = render(<StageRecordingDubEngine />);
  expect(pause).toHaveBeenCalledOnce();
  expect(lookup).toHaveBeenLastCalledWith('transcript', 'es', true, { stage: true, request: undefined });
  ready.value = true;
  view.rerender(<StageRecordingDubEngine />);
  expect(lookup).toHaveBeenLastCalledWith('transcript', 'es', true, {
    stage: true, request: getStageRecordingLanguage(state.spaceId).request,
  });
  expect(resume).not.toHaveBeenCalled();
  state.loading = false;
  view.rerender(<StageRecordingDubEngine />);
  expect(resume).toHaveBeenCalledOnce();
  view.unmount();
});

it('keeps a translated preview on another replay silent and read-only', () => {
  state.spaceId = 'preview';
  ready.value = true;
  setStageRecordingLanguage(state.spaceId, 'es');
  const view = render(<StageRecordingDubEngine />);
  expect(lookup).toHaveBeenLastCalledWith('transcript', 'es', true, { stage: true, request: undefined });
  expect(speak.mock.lastCall?.[1]).toBeNull();
  view.unmount();
});
