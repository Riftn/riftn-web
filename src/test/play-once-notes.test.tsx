import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RoundVideoNote } from '@/components/app/chat/RoundVideoNote';
import { VoiceStripPlayer } from '@/components/app/audio/VoiceStripPlayer';
import { seenOnceKind, seenOnceLabel } from '@/lib/dm-destruct';

const audios: HTMLAudioElement[] = [];
beforeEach(() => {
  audios.length = 0;
  const RealAudio = window.Audio;
  vi.stubGlobal('Audio', class { constructor() { const a = new RealAudio(); audios.push(a); return a; } });
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) { this.dispatchEvent(new Event('play')); return Promise.resolve(); });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('play-once voice note', () => {
  it('is spent once, when it ends', () => {
    const played = vi.fn();
    const view = render(<VoiceStripPlayer src="blob:v" once="theirs" onPlayed={played} />);
    fireEvent.click(screen.getByRole('button'));
    expect(played).not.toHaveBeenCalled();
    act(() => { audios[0].dispatchEvent(new Event('ended')); });
    view.unmount();
    expect(played).toHaveBeenCalledTimes(1);
  });
  it('is spent when the chat is left halfway, and kept when it was never started', () => {
    const played = vi.fn();
    const untouched = render(<VoiceStripPlayer src="blob:v" once="theirs" onPlayed={played} />);
    untouched.unmount();
    expect(played).not.toHaveBeenCalled();
    const started = render(<VoiceStripPlayer src="blob:v" once="theirs" onPlayed={played} />);
    fireEvent.click(screen.getByRole('button'));
    started.unmount();
    expect(played).toHaveBeenCalledTimes(1);
  });
  it('never spends the sender’s own copy', () => {
    const played = vi.fn();
    render(<VoiceStripPlayer src="blob:v" once="mine" onPlayed={played} />);
    fireEvent.click(screen.getByRole('button'));
    act(() => { audios[0].dispatchEvent(new Event('ended')); });
    expect(played).not.toHaveBeenCalled();
  });
});

describe('play-once video note', () => {
  it('does not preview itself, then is replaced by the opened line', () => {
    const played = vi.fn();
    const { container } = render(<RoundVideoNote src="blob:n" once="theirs" onPlayed={played} />);
    const video = container.querySelector('video')!;
    expect(video.autoplay).toBe(false);
    fireEvent.click(screen.getByRole('button'));
    fireEvent(video, new Event('ended'));
    expect(played).toHaveBeenCalledTimes(1);
    expect(container.querySelector('video')).toBeNull();
    expect(container.querySelector('[data-note-opened="note"]')).not.toBeNull();
  });
});

describe('what a seen-once message was', () => {
  it('tells voice and video notes apart from photos and videos', () => {
    expect(seenOnceKind({ msgType: 'voice' })).toBe('voice');
    expect(seenOnceKind({ msgType: 'media', mediaUrls: [{ type: 'video' }], mediaOptions: { round: true } })).toBe('note');
    expect(seenOnceKind({ msgType: 'media', mediaUrls: [{ type: 'video' }] })).toBe('video');
    expect(seenOnceKind({ msgType: 'media', destruct: { mode: 'view', kind: 'voice' } })).toBe('voice');
    expect(seenOnceLabel('voice', true)).toContain('Voice note');
  });
});
