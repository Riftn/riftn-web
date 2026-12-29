import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useVoiceSampleRecorder } from './use-voice-sample-recorder';

afterEach(() => vi.unstubAllGlobals());

it('releases a microphone granted after the drawer closes', async () => {
  const stop = vi.fn();
  const stream = { getTracks: () => [{ stop }] };
  let grant!: (stream: unknown) => void;
  vi.stubGlobal('navigator', {
    mediaDevices: { getUserMedia: () => new Promise(resolve => { grant = resolve; }) },
  });
  const onSample = vi.fn();
  const hook = renderHook(({ open }) => useVoiceSampleRecorder(open, onSample, vi.fn()), {
    initialProps: { open: true },
  });
  let pending!: Promise<void>;
  act(() => { pending = hook.result.current.startRecording(); });
  hook.rerender({ open: false });
  await act(async () => { grant(stream); await pending; });
  expect(stop).toHaveBeenCalledOnce();
  expect(onSample).not.toHaveBeenCalled();
});

it('cancelling a take closes the mic and hands nothing over', async () => {
  const stop = vi.fn();
  const stream = { getTracks: () => [{ stop }] };
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => stream } });
  class FakeRecorder {
    state = 'inactive';
    mimeType = 'audio/webm';
    ondataavailable: ((event: { data: Blob }) => void) | null = null;
    onstop: (() => void) | null = null;
    start() { this.state = 'recording'; }
    stop() { this.state = 'inactive'; this.ondataavailable?.({ data: new Blob(['x']) }); this.onstop?.(); }
  }
  vi.stubGlobal('MediaRecorder', Object.assign(FakeRecorder, { isTypeSupported: () => true }));
  const onSample = vi.fn();
  const hook = renderHook(() => useVoiceSampleRecorder(true, onSample, vi.fn()));
  await act(async () => { await hook.result.current.startRecording(); });
  expect(hook.result.current.recording).toBe(true);
  act(() => { hook.result.current.cancelRecording(); });
  expect(hook.result.current.recording).toBe(false);
  expect(stop).toHaveBeenCalled();
  expect(onSample).not.toHaveBeenCalled();
});
