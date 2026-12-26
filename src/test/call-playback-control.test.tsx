import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CallPlaybackControl } from '@/components/app/chat/calls/CallPlaybackControl';
import { readFileSync } from 'node:fs';

const setPlaybackDevice = vi.hoisted(() => vi.fn());
vi.mock('@/contexts/CallContext', () => ({ useCall: () => ({ playbackDevice: '', setPlaybackDevice }) }));
vi.mock('@/lib/api/dehub/users', () => ({ getAccountSummaries: vi.fn() }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('keeps the speaker visible and blocks repeat clicks while switching outputs', async () => {
  vi.stubGlobal('HTMLMediaElement', class extends HTMLMediaElement { setSinkId() { return Promise.resolve(); } });
  vi.stubGlobal('navigator', {
    userAgent: 'Chrome/130',
    mediaDevices: Object.assign(new EventTarget(), {
      enumerateDevices: async () => [{ kind: 'audiooutput', deviceId: 'desk', label: 'Desk' }],
    }),
  });
  let finish!: (ok: boolean) => void;
  setPlaybackDevice.mockReturnValue(new Promise<boolean>(resolve => { finish = resolve; }));
  const stageStyles = readFileSync('src/styles/call-stage.css', 'utf8');
  render(<>
    <style>{stageStyles}</style>
    <button className="call-btn" disabled>Unavailable</button>
    <CallPlaybackControl />
  </>);
  const button = await screen.findByRole('button', { name: 'calls.speaker' });
  const opacity = getComputedStyle(button).opacity;
  fireEvent.click(button);
  expect(button).toBeDisabled();
  expect(button).toHaveAttribute('aria-busy', 'true');
  expect(getComputedStyle(button).opacity).toBe(opacity);
  expect(getComputedStyle(screen.getByText('Unavailable')).opacity).toBe('0.38');
  fireEvent.click(button);
  expect(setPlaybackDevice).toHaveBeenCalledTimes(1);
  await act(async () => { finish(true); });
  expect(button).toBeEnabled();
});
