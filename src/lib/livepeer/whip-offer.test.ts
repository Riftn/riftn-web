import { describe, expect, it, vi } from 'vitest';
import { preferH264, withLineFloor } from './whip';

const sdp = [
  'm=audio 9 UDP/TLS/RTP/SAVPF 111', 'a=rtpmap:111 opus/48000/2', 'a=fmtp:111 minptime=10',
  'm=video 9 UDP/TLS/RTP/SAVPF 96 102 103', 'a=rtpmap:96 VP8/90000', 'a=rtpmap:102 H264/90000',
  'a=fmtp:102 packetization-mode=1', 'a=rtpmap:103 rtx/90000', 'a=fmtp:103 apt=102', '',
].join('\r\n');

describe('withLineFloor', () => {
  it('gives every picture codec a floor and leaves sound and resends alone', () => {
    const lines = withLineFloor(sdp).split('\r\n');
    expect(lines).toContain('a=fmtp:102 packetization-mode=1;x-google-min-bitrate=400');
    expect(lines).toContain('a=fmtp:96 x-google-min-bitrate=400');
    expect(lines).toContain('a=fmtp:111 minptime=10');
    expect(lines).toContain('a=fmtp:103 apt=102');
  });

  it('leaves a sound-only answer as it is', () => {
    const sound = sdp.split('m=video')[0];
    expect(withLineFloor(sound)).toBe(sound);
  });
});

describe('preferH264', () => {
  const codec = (mimeType: string) => ({ mimeType, clockRate: 90000 });
  const offered = (names: string[]) => {
    vi.stubGlobal('RTCRtpSender', { getCapabilities: () => ({ codecs: names.map(codec) }) });
    const set = vi.fn();
    const only = preferH264({ setCodecPreferences: set });
    return { only, names: set.mock.calls[0]?.[0].map((c: { mimeType: string }) => c.mimeType) };
  };

  it('offers H.264 alone, so the browser cannot move to a picture phones cannot play', () => {
    expect(offered(['video/VP8', 'video/rtx', 'video/H264', 'video/AV1', 'video/red'])).toEqual({
      only: true,
      names: ['video/H264', 'video/rtx', 'video/red'],
    });
  });

  it('leaves a browser without H.264 as it is', () => {
    expect(offered(['video/VP8', 'video/rtx'])).toEqual({ only: false, names: undefined });
  });
});
