import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { VoiceStripPlayer } from './VoiceStripPlayer';
import { holdMicAudioSession } from '@/lib/audio-session';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string, options?: { defaultValue?: string }) => options?.defaultValue ?? key }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'audioSession');
});

it('requests playback on a tap and respects a microphone already in use', () => {
  const session = { type: 'auto' };
  Object.defineProperty(navigator, 'audioSession', { configurable: true, value: session });
  vi.stubGlobal('AudioContext', undefined);
  vi.stubGlobal('Audio', class extends EventTarget {
    paused = true;
    play = vi.fn().mockResolvedValue(undefined);
    pause() {}
    removeAttribute() {}
    load() {}
  });
  const view = render(<VoiceStripPlayer src="/note.m4a" />);
  const play = screen.getByRole('button', { name: 'Play voice note' });
  expect(session.type).toBe('auto');
  fireEvent.click(play);
  expect(session.type).toBe('playback');
  const release = holdMicAudioSession();
  try {
    fireEvent.click(play);
    expect(session.type).toBe('auto');
  } finally {
    release();
    view.unmount();
  }
  expect(session.type).toBe('playback');
});
