import { afterEach, expect, it, vi } from 'vitest';
import { requestDisplayCapture } from './display-capture';
import { needsShareAudioSender } from './whip';
import { createAudioDesk } from '../studio/audio-desk';

afterEach(() => { vi.unstubAllGlobals(); });

function audioTrack() {
  return { kind: 'audio', readyState: 'live', enabled: true, stop: vi.fn() } as unknown as MediaStreamTrack;
}

function streamOf(...tracks: MediaStreamTrack[]) {
  return { getAudioTracks: () => tracks } as MediaStream;
}

async function pickWindow(audio?: MediaStreamTrack) {
  const video = { readyState: 'live', getSettings: () => ({ displaySurface: 'window' }) };
  const picked = { ...streamOf(...(audio ? [audio] : [])), getVideoTracks: () => [video] };
  const getDisplayMedia = vi.fn().mockResolvedValue(picked);
  vi.stubGlobal('navigator', { mediaDevices: { getDisplayMedia } });
  const result = await requestDisplayCapture({});
  expect(getDisplayMedia).toHaveBeenCalledTimes(1);
  return result.getAudioTracks()[0] ?? null;
}

it('keeps a silent window silent without requesting another source', async () => {
  const shared = await pickWindow();
  expect(shared).toBeNull();
  expect(needsShareAudioSender({ hasAudioSender: false }, streamOf(), shared)).toBe(false);
});

it('requires a new sender only for an adopted live track on a video-only session', async () => {
  const source = audioTrack();
  const shared = await pickWindow(source);
  expect(shared).toBe(source);
  const outgoing = streamOf(source);
  const videoOnly = { hasAudioSender: false };
  expect(needsShareAudioSender(videoOnly, outgoing, shared)).toBe(true);
  expect(needsShareAudioSender({ hasAudioSender: true }, outgoing, shared)).toBe(false);
  expect(needsShareAudioSender(null, outgoing, shared)).toBe(false);
  expect(needsShareAudioSender(videoOnly, null, shared)).toBe(false);
  expect(needsShareAudioSender(videoOnly, streamOf(audioTrack()), shared)).toBe(false);
  Object.assign(source, { readyState: 'ended' });
  expect(needsShareAudioSender(videoOnly, outgoing, shared)).toBe(false);
});

it('connects window sound to the game strip without replacing the desk output', async () => {
  const shared = await pickWindow(audioTrack());
  const output = audioTrack();
  const connect = vi.fn();
  const disconnect = vi.fn();
  const inputs: MediaStreamTrack[] = [];
  const gains: object[] = [];
  vi.stubGlobal('MediaStream', class {
    constructor(readonly tracks: MediaStreamTrack[]) {}
  });
  vi.stubGlobal('AudioContext', class extends EventTarget {
    state = 'running';
    createMediaStreamDestination = () => ({ stream: streamOf(output) });
    createMediaStreamSource = (stream: { tracks: MediaStreamTrack[] }) => {
      inputs.push(...stream.tracks);
      return { connect, disconnect };
    };
    createDynamicsCompressor = () => ({
      threshold: {}, knee: {}, ratio: {}, attack: {}, release: {}, connect: vi.fn(),
    });
    createGain = () => {
      const node = { connect: vi.fn() };
      gains.push(node);
      return node;
    };
    createAnalyser = () => ({});
    resume = async () => {};
    close = async () => { this.state = 'closed'; this.dispatchEvent(new Event('statechange')); };
  });

  const desk = await createAudioDesk();
  try {
    desk.setInput('game', shared);
    expect(inputs).toEqual([shared]);
    expect(connect).toHaveBeenCalledWith(gains[1]);
    expect(desk.hasInput('game')).toBe(true);
    expect(desk.hasInput('mic')).toBe(false);
    expect(desk.track).toBe(output);
    desk.setInput('game', null);
    expect(disconnect).toHaveBeenCalledOnce();
    expect(desk.hasInput('game')).toBe(false);
    expect(shared?.stop).not.toHaveBeenCalled();
  } finally {
    desk.close();
  }
});
