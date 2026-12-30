import { expect, it, vi } from 'vitest';
import { createGuestMixer } from './guest-mixer';

vi.mock('@/lib/studio/frame-clock', () => ({ startFrameClock: () => () => undefined }));

it('sends two pictures and both microphones, monitoring the guest alone', async () => {
  const makeTrack = (kind: string) => ({ kind, readyState: 'live', stop: vi.fn() }) as unknown as MediaStreamTrack;
  const host = { video: makeTrack('video'), audio: makeTrack('audio') };
  const guest = { video: makeTrack('video'), audio: makeTrack('audio'), id: 'guest', muted: false, label: '' };
  const picture = makeTrack('video');
  const sound = makeTrack('audio');
  class Stream {
    constructor(private tracks: MediaStreamTrack[]) {}
    getTracks() { return this.tracks; }
    getVideoTracks() { return this.tracks.filter(t => t.kind === 'video'); }
    getAudioTracks() { return this.tracks.filter(t => t.kind === 'audio'); }
  }
  const screen = { stream: new Stream([sound]) };
  const speaker = {};
  const node = () => ({ connect: vi.fn(target => target), disconnect: vi.fn() });
  const own = node();
  const remote = node();
  const volume = { ...node(), gain: { value: 1 } };
  class Context {
    state = 'running';
    destination = speaker;
    resume = async () => undefined;
    close = async () => undefined;
    createMediaStreamDestination = () => screen;
    createMediaStreamSource = (stream: Stream) => stream.getAudioTracks()[0] === host.audio ? own : remote;
    createGain = () => volume;
  }
  const drawImage = vi.fn();
  const ctx = { drawImage, fillRect: vi.fn(), save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), rect: vi.fn(), clip: vi.fn() };
  const canvas = { getContext: () => ctx, captureStream: () => new Stream([picture]) };
  class Player { readyState = 4; videoWidth = 540; videoHeight = 960; play = async () => undefined; }
  vi.stubGlobal('MediaStream', Stream);
  vi.stubGlobal('Audio', Player);
  vi.stubGlobal('window', { AudioContext: Context });
  vi.stubGlobal('document', { createElement: (tag: string) => tag === 'canvas' ? canvas : new Player() });
  const mixer = createGuestMixer({ width: 540, height: 960, fps: 24 });
  try {
    mixer.setGuests([guest]);
    await mixer.start(host, '');
    expect(mixer.output()?.getTracks()).toEqual([picture, sound]);
    expect(drawImage).toHaveBeenCalledTimes(2);
    expect(own.connect).toHaveBeenCalledWith(screen);
    expect(own.connect).not.toHaveBeenCalledWith(speaker);
    expect(remote.connect).toHaveBeenCalledWith(volume);
    expect(volume.connect).toHaveBeenCalledWith(screen);
    expect(volume.connect).toHaveBeenCalledWith(speaker);
    mixer.setGuests([{ ...guest, muted: true }]);
    expect(volume.gain.value).toBe(0);
    mixer.setGuests([]);
    expect(remote.disconnect).toHaveBeenCalled();
    await mixer.stop();
    expect(mixer.output()).toBeNull();
    expect(picture.stop).toHaveBeenCalled();
    expect(sound.stop).toHaveBeenCalled();
    expect(host.audio.stop).not.toHaveBeenCalled();
    expect(guest.video.stop).not.toHaveBeenCalled();
  } finally { await mixer.stop(); vi.unstubAllGlobals(); }
});
