import { createHash } from 'node:crypto';

// Pin the public artwork once at build time. Share requests stay on Riftn.
const revision = 'e51a682400c264973001f7746ba63c82bfb8c712';
const artwork = {
  ascii: '9c57f08936c1be406c24005f54e85f2776ec3603',
  legion: 'ba0dcb3b02e1311380ba8b758cb24a2d191e54c7',
  many: 'c9e14442fe20fb356ed64cf5ffbc4bdd9ef0365c',
};

// The file host answers 503 for a few seconds now and then. One such answer
// used to stop a whole release, so each try waits longer:
// 3, 6, 12, 24, 48 and 60 seconds.
async function read(url, path) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error('Cannot fetch ' + path + ' (' + response.status + ')');
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      if (attempt === 6) throw error;
      await new Promise(done => setTimeout(done, Math.min(60_000, 3000 * 2 ** attempt)));
    }
  }
}

export async function inviteArtwork() {
  const files = new Map();
  for (const [name, blob] of Object.entries(artwork)) {
    const path = '/brand-kit/bg/' + name + '.jpg';
    const url = 'https://raw.githubusercontent.com/Riftn/riftn-web/' + revision + '/public' + path;
    const bytes = await read(url, path);
    const hash = createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
    if (hash !== blob) throw new Error('Unexpected artwork for ' + path);
    files.set(path, bytes);
  }
  return files;
}
