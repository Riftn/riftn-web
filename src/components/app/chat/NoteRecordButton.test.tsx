import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { NoteRecordButton } from './NoteRecordButton';

vi.mock('@/components/app/audio/LiveMicBars', () => ({ LiveMicBars: () => null }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/lib/voice-recording', () => ({
  createVoiceRecorder: (stream: MediaStream) => ({
    stream, state: 'recording', mimeType: 'audio/webm',
    ondataavailable: (_event: { data: Blob }) => {},
    onstop: () => {},
    start() {},
    stop() {
      this.ondataavailable({ data: new Blob(['voice']) });
      this.onstop();
    },
  }),
  voiceRecordingBlob: (parts: Blob[]) => new Blob(parts),
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each(['dm.send', 'common.cancel'])('holds private audio until %s', async action => {
  vi.useFakeTimers();
  localStorage.removeItem('riftn.chat.noteMode');
  const stop = vi.fn();
  vi.stubGlobal('navigator', { mediaDevices: {
    getUserMedia: async () => ({ getTracks: () => [{ stop }] }),
  } });
  const send = vi.fn();
  render(<NoteRecordButton confirmVoice onVoice={send} onVideo={vi.fn()} />);
  const mic = screen.getByRole('button', { name: 'dm.voiceNoteButton' });
  fireEvent.pointerDown(mic);
  await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
  fireEvent.pointerUp(mic);
  expect(stop).toHaveBeenCalledOnce();
  expect(send).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: action }));
  expect(send).toHaveBeenCalledTimes(action === 'dm.send' ? 1 : 0);
});
