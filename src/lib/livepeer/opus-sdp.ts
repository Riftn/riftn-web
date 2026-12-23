/**
 * Ask for a broadcast's Opus audio in stereo, at full rate.
 *
 * WebRTC decodes Opus as mono unless the SDP says `stereo=1`, whatever the
 * broadcaster sends. Lives publish stereo at 256k (music, game sound), so a
 * viewer on WebRTC heard it folded down to one channel. Set on the offer
 * (what this side wants to receive) and on the answer it reads back. A mono
 * broadcast is unaffected. The app's libs/whep.ts does the same.
 */
export function withStereoOpus(sdp: string): string {
  const pts = new Set<string>();
  for (const line of sdp.split(/\r?\n/)) {
    const m = /^a=rtpmap:(\d+) opus\/48000/i.exec(line);
    if (m) pts.add(m[1]);
  }
  if (!pts.size) return sdp;
  const wanted = ['stereo=1', 'sprop-stereo=1', 'maxplaybackrate=48000'];
  return sdp
    .split(/(\r?\n)/)
    .map((line) => {
      const m = /^a=fmtp:(\d+) (.*)$/.exec(line);
      if (!m || !pts.has(m[1])) return line;
      const params = m[2].split(';').map((p) => p.trim()).filter(Boolean);
      const keys = new Set(params.map((p) => p.split('=')[0]));
      for (const w of wanted) if (!keys.has(w.split('=')[0])) params.push(w);
      return `a=fmtp:${m[1]} ${params.join(';')}`;
    })
    .join('');
}
