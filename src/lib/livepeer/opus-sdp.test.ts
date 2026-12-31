import { describe, expect, it } from 'vitest';
import { withStereoOpus } from './opus-sdp';

describe('withStereoOpus', () => {
  it('asks for stereo Opus and leaves other codecs alone', () => {
    const sdp = 'm=audio 9 UDP/TLS/RTP/SAVPF 111 63\r\na=rtpmap:111 opus/48000/2\r\na=fmtp:111 minptime=10;useinbandfec=1\r\na=rtpmap:63 red/48000/2\r\na=fmtp:63 111/111\r\n';
    const out = withStereoOpus(sdp);
    expect(out).toContain('a=fmtp:111 minptime=10;useinbandfec=1;stereo=1;sprop-stereo=1;maxplaybackrate=48000\r\n');
    expect(out).toContain('a=fmtp:63 111/111\r\n');
  });

  it('keeps a value already set and ignores SDP without Opus', () => {
    expect(withStereoOpus('a=rtpmap:111 opus/48000/2\na=fmtp:111 stereo=0\n')).toContain('a=fmtp:111 stereo=0;sprop-stereo=1;maxplaybackrate=48000\n');
    expect(withStereoOpus('m=video 9 UDP/TLS/RTP/SAVPF 96\n')).toBe('m=video 9 UDP/TLS/RTP/SAVPF 96\n');
  });
});
