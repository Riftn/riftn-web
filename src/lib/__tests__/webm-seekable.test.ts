// @vitest-environment node
//
// Not jsdom: its Blob has no arrayBuffer(), so every slice this pass reads
// throws and the module dutifully hands the input straight back. Real browsers
// have had it since Chrome 76, and nothing here touches the DOM.

/**
 * The invariant that matters here is not "a Cues element exists" — it is that
 * every CueClusterPosition names a byte that is still the start of the cluster
 * it claims, in the file we actually write.
 *
 * The first version of this pass got that wrong in a way nothing else would
 * have caught: cue positions were recorded against the *input* layout, while
 * inserting a SeekHead and a Duration pushes every cluster 79 bytes further
 * into the output. The file parsed, played start to finish, and reported the
 * right duration — every seek just landed in the middle of the header. So the
 * test walks the index and dereferences it, rather than trusting its shape.
 */
import { describe, it, expect } from 'vitest';
import { makeWebmSeekable } from '@/lib/webm-seekable';

// ─── A MediaRecorder-shaped WebM, built the way Chrome builds one ──────────
// Unknown-size Segment, unknown-size clusters, no Duration, no Cues.

function concat(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

function sizeVint(value: number): Uint8Array<ArrayBuffer> {
  let length = 1;
  while (length < 8 && value >= Math.pow(2, 7 * length) - 1) length++;
  const out = new Uint8Array(length);
  let v = value;
  for (let i = length - 1; i > 0; i--) { out[i] = v % 256; v = Math.floor(v / 256); }
  out[0] = v | (0x80 >> (length - 1));
  return out;
}

function uint(value: number): Uint8Array<ArrayBuffer> {
  let length = 1;
  while (length < 8 && value >= Math.pow(2, 8 * length)) length++;
  const out = new Uint8Array(length);
  let v = value;
  for (let i = length - 1; i >= 0; i--) { out[i] = v % 256; v = Math.floor(v / 256); }
  return out;
}

const id = (...bytes: number[]): Uint8Array<ArrayBuffer> => new Uint8Array(bytes);
const el = (elementId: Uint8Array, payload: Uint8Array) =>
  concat([elementId, sizeVint(payload.length), payload]);
const uintEl = (elementId: Uint8Array, value: number) => el(elementId, uint(value));
const strEl = (elementId: Uint8Array, value: string) =>
  el(elementId, new TextEncoder().encode(value));

const EBML_HEADER = el(id(0x1a, 0x45, 0xdf, 0xa3), concat([
  uintEl(id(0x42, 0x86), 1),
  uintEl(id(0x42, 0xf7), 1),
  uintEl(id(0x42, 0xf2), 4),
  uintEl(id(0x42, 0xf3), 8),
  strEl(id(0x42, 0x82), 'webm'),
  uintEl(id(0x42, 0x87), 4),
  uintEl(id(0x42, 0x85), 2),
]));

/** Segment with EBML's unknown-size marker, exactly as MediaRecorder writes it. */
const SEGMENT_HEADER = concat([
  id(0x18, 0x53, 0x80, 0x67),
  id(0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff),
]);

const INFO = el(id(0x15, 0x49, 0xa9, 0x66), concat([
  uintEl(id(0x2a, 0xd7, 0xb1), 1_000_000),
  strEl(id(0x4d, 0x80), 'Chrome'),
  strEl(id(0x57, 0x41), 'Chrome'),
]));

const TRACKS = el(id(0x16, 0x54, 0xae, 0x6b), el(id(0xae), concat([
  uintEl(id(0xd7), 1),
  uintEl(id(0x73, 0xc5), 1),
  uintEl(id(0x83), 2),
  strEl(id(0x86), 'A_OPUS'),
])));

/** One unknown-size cluster holding `blocks` 20 ms SimpleBlocks. */
function cluster(timecode: number, blocks: number): Uint8Array<ArrayBuffer> {
  const parts: Uint8Array[] = [uintEl(id(0xe7), timecode)];
  for (let i = 0; i < blocks; i++) {
    const relative = i * 20;
    const payload = new Uint8Array(4 + 12);
    payload[0] = 0x81;                       // track 1
    payload[1] = (relative >> 8) & 0xff;     // int16 BE, big end first
    payload[2] = relative & 0xff;
    payload[3] = 0x80;                       // keyframe flag
    payload.fill(0x42, 4);                   // stand-in for Opus frame data
    parts.push(el(id(0xa3), payload));
  }
  return concat([
    id(0x1f, 0x43, 0xb6, 0x75),
    id(0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff),
    concat(parts),
  ]);
}

interface RecorderWebm {
  bytes: Uint8Array<ArrayBuffer>;
  clusterRegion: Uint8Array<ArrayBuffer>;
}

function recorderWebm(clusterCount: number): RecorderWebm {
  const clusters: Uint8Array[] = [];
  for (let i = 0; i < clusterCount; i++) clusters.push(cluster(i * 1000, 50));
  const clusterRegion = concat(clusters);
  return {
    bytes: concat([EBML_HEADER, SEGMENT_HEADER, INFO, TRACKS, clusterRegion]),
    clusterRegion,
  };
}

const blobOf = (bytes: Uint8Array<ArrayBuffer>) => new Blob([bytes], { type: 'audio/webm' });

// ─── Just enough of a reader to dereference the index ──────────────────────

interface Header { id: number; size: number; unknown: boolean; headerLength: number }

function vint(buf: Uint8Array, pos: number, strip: boolean) {
  const first = buf[pos];
  if (first === undefined || first === 0) return null;
  let length = 1;
  let mask = 0x80;
  while ((first & mask) === 0) { mask >>= 1; length++; }
  const valueMask = 0xff >> length;
  let value = strip ? first & valueMask : first;
  let unknown = (first & valueMask) === valueMask;
  for (let i = 1; i < length; i++) {
    value = value * 256 + buf[pos + i];
    if (buf[pos + i] !== 0xff) unknown = false;
  }
  return { value, length, unknown };
}

function header(buf: Uint8Array, pos: number): Header | null {
  const elementId = vint(buf, pos, false);
  if (!elementId) return null;
  const size = vint(buf, pos + elementId.length, true);
  if (!size) return null;
  return {
    id: elementId.value,
    size: size.unknown ? 0 : size.value,
    unknown: size.unknown,
    headerLength: elementId.length + size.length,
  };
}

function readUint(buf: Uint8Array, pos: number, length: number) {
  let value = 0;
  for (let i = 0; i < length; i++) value = value * 256 + buf[pos + i];
  return value;
}

/** Every level-1 element, with offsets relative to the Segment's content. */
function segmentChildren(bytes: Uint8Array) {
  const ebml = header(bytes, 0)!;
  const segment = header(bytes, ebml.headerLength + ebml.size)!;
  const contentStart = ebml.headerLength + ebml.size + segment.headerLength;
  const found: { id: number; position: number; absolute: number; header: Header }[] = [];
  let pos = contentStart;
  while (pos < bytes.length) {
    const el = header(bytes, pos);
    if (!el) break;
    found.push({ id: el.id, position: pos - contentStart, absolute: pos, header: el });
    if (el.unknown) break; // clusters — the walk stops here
    pos += el.headerLength + el.size;
  }
  return { contentStart, found, segment };
}

async function bytesOf(blob: Blob) {
  return new Uint8Array(await blob.arrayBuffer());
}

/** A cluster that declares its size, as some muxers write them. */
function sizedCluster(timecode: number, blocks: number): Uint8Array<ArrayBuffer> {
  const open = cluster(timecode, blocks);
  const content = open.subarray(4 + 8);
  return concat([id(0x1f, 0x43, 0xb6, 0x75), sizeVint(content.length), content]);
}

function countOf(haystack: Uint8Array, needle: number[]): number {
  let count = 0;
  outer: for (let i = 0; i + needle.length <= haystack.length; i++) {
    for (let j = 0; j < needle.length; j++) if (haystack[i + j] !== needle[j]) continue outer;
    count++;
  }
  return count;
}

/**
 * Walk the Cues from the SeekHead and dereference every point: the byte it
 * names must start a Cluster whose Timecode is the CueTime. Returns the times.
 */
function cueTimes(out: Uint8Array): number[] {
  const { contentStart, found } = segmentChildren(out);
  const seekHead = found.find((e) => e.id === 0x114d9b74)!;
  let cuesAt = -1;
  let seek = seekHead.absolute + seekHead.header.headerLength;
  const seekEnd = seek + seekHead.header.size;
  while (seek < seekEnd) {
    const entry = header(out, seek)!;
    let target = 0;
    let position = -1;
    let field = seek + entry.headerLength;
    while (field < seek + entry.headerLength + entry.size) {
      const f = header(out, field)!;
      const at = field + f.headerLength;
      if (f.id === 0x53ab) target = readUint(out, at, f.size);
      if (f.id === 0x53ac) position = readUint(out, at, f.size);
      field = at + f.size;
    }
    if (target === 0x1c53bb6b) cuesAt = contentStart + position;
    seek += entry.headerLength + entry.size;
  }
  const cues = header(out, cuesAt)!;
  expect(cues.id).toBe(0x1c53bb6b);

  const times: number[] = [];
  let cue = cuesAt + cues.headerLength;
  const cuesEnd = cue + cues.size;
  while (cue < cuesEnd) {
    const point = header(out, cue)!;
    let cueTime = -1;
    let cuePosition = -1;
    let field = cue + point.headerLength;
    while (field < cue + point.headerLength + point.size) {
      const f = header(out, field)!;
      const at = field + f.headerLength;
      if (f.id === 0xb3) cueTime = readUint(out, at, f.size);
      if (f.id === 0xb7) {
        let g = at;
        while (g < at + f.size) {
          const inner = header(out, g)!;
          if (inner.id === 0xf1) cuePosition = readUint(out, g + inner.headerLength, inner.size);
          g += inner.headerLength + inner.size;
        }
      }
      field = at + f.size;
    }
    const target = header(out, contentStart + cuePosition)!;
    expect(target.id).toBe(0x1f43b675);
    const timecode = header(out, contentStart + cuePosition + target.headerLength)!;
    expect(timecode.id).toBe(0xe7);
    const at = contentStart + cuePosition + target.headerLength + timecode.headerLength;
    expect(readUint(out, at, timecode.size)).toBe(cueTime);
    times.push(cueTime);
    cue += point.headerLength + point.size;
  }
  return times;
}

describe('makeWebmSeekable', () => {
  it('writes a Duration derived from the audio, not from the wall clock', async () => {
    // 10 clusters, each 50 blocks × 20 ms: the last block starts at 9980 ms
    // and runs for one more frame.
    const result = await makeWebmSeekable(blobOf(recorderWebm(10).bytes));
    expect(result.changed, result.reason).toBe(true);
    expect(result.durationMs).toBe(10_000);
    expect(result.cuePoints).toBe(10);
  });

  it('points a SeekHead at the Cues, which is what makes ExoPlayer look', async () => {
    const result = await makeWebmSeekable(blobOf(recorderWebm(5).bytes));
    const out = await bytesOf(result.blob);
    const { contentStart, found } = segmentChildren(out);

    // The SeekHead must come first: ExoPlayer decides seekability the moment
    // it meets a cluster, so a pointer arriving later is a pointer ignored.
    expect(found[0].id).toBe(0x114d9b74);

    const seekHead = found[0];
    const targets = new Map<number, number>();
    let pos = seekHead.absolute + seekHead.header.headerLength;
    const end = pos + seekHead.header.size;
    while (pos < end) {
      const entry = header(out, pos)!;
      let seekId = 0;
      let seekPosition = 0;
      let field = pos + entry.headerLength;
      while (field < pos + entry.headerLength + entry.size) {
        const f = header(out, field)!;
        const at = field + f.headerLength;
        if (f.id === 0x53ab) seekId = readUint(out, at, f.size);
        if (f.id === 0x53ac) seekPosition = readUint(out, at, f.size);
        field = at + f.size;
      }
      targets.set(seekId, seekPosition);
      pos += entry.headerLength + entry.size;
    }

    // Every pointer must dereference to the element it claims.
    for (const [target, position] of targets) {
      expect(header(out, contentStart + position)!.id).toBe(target);
    }
    expect(targets.has(0x1c53bb6b)).toBe(true); // Cues
  });

  it('gives every cue a position that is still a cluster after the rewrite', async () => {
    const result = await makeWebmSeekable(blobOf(recorderWebm(24).bytes));
    const out = await bytesOf(result.blob);
    const { contentStart, found } = segmentChildren(out);

    // Cues sit after the clusters, so find them from the tail of the file.
    const clusterStart = found[found.length - 1].absolute;
    let pos = clusterStart;
    while (pos < out.length) {
      const el = header(out, pos)!;
      if (el.id === 0x1c53bb6b) break;
      // Walk an unknown-size cluster by its children.
      let q = pos + el.headerLength;
      while (q < out.length) {
        const child = header(out, q)!;
        if (child.id === 0x1f43b675 || child.id === 0x1c53bb6b) break;
        q += child.headerLength + child.size;
      }
      pos = q;
    }
    const cues = header(out, pos)!;
    expect(cues.id).toBe(0x1c53bb6b);

    let seen = 0;
    let cue = pos + cues.headerLength;
    const cuesEnd = cue + cues.size;
    while (cue < cuesEnd) {
      const point = header(out, cue)!;
      let cueTime = -1;
      let cuePosition = -1;
      let field = cue + point.headerLength;
      while (field < cue + point.headerLength + point.size) {
        const f = header(out, field)!;
        const at = field + f.headerLength;
        if (f.id === 0xb3) cueTime = readUint(out, at, f.size);
        if (f.id === 0xb7) {
          let g = at;
          while (g < at + f.size) {
            const inner = header(out, g)!;
            if (inner.id === 0xf1) {
              cuePosition = readUint(out, g + inner.headerLength, inner.size);
            }
            g += inner.headerLength + inner.size;
          }
        }
        field = at + f.size;
      }

      // Dereference: the byte named must start a Cluster whose Timecode is
      // the CueTime. This is the assertion that would have failed before.
      const target = header(out, contentStart + cuePosition)!;
      expect(target.id).toBe(0x1f43b675);
      const timecode = header(out, contentStart + cuePosition + target.headerLength)!;
      expect(timecode.id).toBe(0xe7);
      const at = contentStart + cuePosition + target.headerLength + timecode.headerLength;
      expect(readUint(out, at, timecode.size)).toBe(cueTime);

      seen++;
      cue += point.headerLength + point.size;
    }
    expect(seen).toBe(24);
  });

  it('copies the cluster payload through byte for byte', async () => {
    // Nothing is re-encoded, so the audio must survive bit-for-bit; only the
    // bytes around it move.
    const { bytes, clusterRegion } = recorderWebm(8);
    const result = await makeWebmSeekable(blobOf(bytes));
    const out = await bytesOf(result.blob);
    const found = segmentChildren(out).found;
    const clustersAt = found[found.length - 1].absolute;
    expect(Array.from(out.subarray(clustersAt, clustersAt + clusterRegion.length)))
      .toEqual(Array.from(clusterRegion));
  });

  it('leaves a file it has already finalised alone', async () => {
    const once = await makeWebmSeekable(blobOf(recorderWebm(6).bytes));
    expect(once.changed).toBe(true);
    const twice = await makeWebmSeekable(once.blob);
    expect(twice.changed).toBe(false);
    expect(twice.reason).toBe('already has a Cues index');
    expect(twice.blob.size).toBe(once.blob.size);
  });

  it('folds a second recorder run into the first stream', async () => {
    // What a host refreshing mid-stage produces: the recording saved before
    // the refresh, then a second complete WebM from the new recorder.
    const { bytes, clusterRegion } = recorderWebm(4);
    const result = await makeWebmSeekable(blobOf(concat([bytes, bytes])));
    expect(result.changed).toBe(true);
    expect(result.joinedStreams).toBe(1);
    expect(result.cuePoints).toBe(8);
    expect(result.durationMs).toBe(8000);

    const out = await bytesOf(result.blob);
    // One stream now: the second EBML header and Segment are gone.
    expect(countOf(out, [0x1a, 0x45, 0xdf, 0xa3])).toBe(1);
    expect(countOf(out, [0x18, 0x53, 0x80, 0x67])).toBe(1);
    // Every cue still lands on the cluster it names, and the second run's
    // clusters carry on from where the first run's audio ended.
    expect(cueTimes(out)).toEqual([0, 1000, 2000, 3000, 4000, 5000, 6000, 7000]);
    // The audio itself is untouched: the same blocks, twice over.
    const block = clusterRegion.subarray(clusterRegion.length - 20);
    expect(countOf(out, Array.from(block))).toBe(countOf(clusterRegion, Array.from(block)) * 2);
  });

  it('folds in every later run, and clusters that declare their size', async () => {
    const first = recorderWebm(3).bytes;
    const sized = concat([EBML_HEADER, SEGMENT_HEADER, INFO, TRACKS, sizedCluster(0, 50), sizedCluster(1000, 25)]);
    const third = recorderWebm(2).bytes;
    const result = await makeWebmSeekable(blobOf(concat([first, sized, third])));
    expect(result.joinedStreams).toBe(2);
    expect(result.cuePoints).toBe(7);
    // 3000 ms, then 1000 + 500 ms, then 2000 ms.
    expect(result.durationMs).toBe(6500);
    const out = await bytesOf(result.blob);
    expect(countOf(out, [0x1a, 0x45, 0xdf, 0xa3])).toBe(1);
    expect(cueTimes(out)).toEqual([0, 1000, 2000, 3000, 4000, 4500, 5500]);
  });

  it('carries a later stream that was encoded differently through untouched', async () => {
    const { bytes } = recorderWebm(4);
    const otherTracks = el(id(0x16, 0x54, 0xae, 0x6b), el(id(0xae), concat([
      uintEl(id(0xd7), 1),
      uintEl(id(0x73, 0xc5), 1),
      uintEl(id(0x83), 2),
      strEl(id(0x86), 'A_VORBIS'),
    ])));
    const other = concat([EBML_HEADER, SEGMENT_HEADER, INFO, otherTracks, cluster(0, 50)]);
    const result = await makeWebmSeekable(blobOf(concat([bytes, other])));
    expect(result.changed).toBe(true);
    expect(result.joinedStreams).toBeUndefined();
    expect(result.cuePoints).toBe(4); // only the first stream is indexed
    const out = await bytesOf(result.blob);
    const tail = out.subarray(out.length - other.length);
    expect(Array.from(tail)).toEqual(Array.from(other));
  });

  it('drops the half-written end of a recording that was cut off', async () => {
    const { bytes } = recorderWebm(3);
    // The tab was refreshed mid-write: two whole blocks of a fourth cluster,
    // then the first bytes of a third block.
    const cutOff = concat([bytes, cluster(3000, 3).subarray(0, 12 + 3 + 18 * 2 + 7)]);
    const result = await makeWebmSeekable(blobOf(cutOff));
    expect(result.changed).toBe(true);
    expect(result.cuePoints).toBe(4);
    expect(result.durationMs).toBe(3040);
    const out = await bytesOf(result.blob);
    expect(cueTimes(out)).toEqual([0, 1000, 2000, 3000]);
    // Nothing of the broken block survives: the file ends on the index.
    expect(countOf(out, [0xa3, 0x90, 0x81])).toBe(152);
  });

  it('joins a later run onto one that was cut off mid-block', async () => {
    const first = concat([recorderWebm(2).bytes, cluster(2000, 3).subarray(0, 12 + 3 + 18 * 2 + 1)]);
    const second = recorderWebm(2).bytes;
    const result = await makeWebmSeekable(blobOf(concat([first, second])));
    expect(result.changed).toBe(true);
    expect(result.joinedStreams).toBe(1);
    const out = await bytesOf(result.blob);
    // 2 s + two 20 ms blocks, then the second run straight after them.
    expect(cueTimes(out)).toEqual([0, 1000, 2000, 2040, 3040]);
    expect(result.durationMs).toBe(4040);
    expect(countOf(out, [0x1a, 0x45, 0xdf, 0xa3])).toBe(1);
    expect(countOf(out, [0xa3, 0x90, 0x81])).toBe(202);
  });

  it('joins a later run that was itself cut off', async () => {
    const first = recorderWebm(2).bytes;
    const second = concat([recorderWebm(1).bytes, cluster(1000, 4).subarray(0, 12 + 3 + 18 * 3 + 2)]);
    const result = await makeWebmSeekable(blobOf(concat([first, second])));
    expect(result.changed).toBe(true);
    expect(result.joinedStreams).toBe(1);
    const out = await bytesOf(result.blob);
    expect(cueTimes(out)).toEqual([0, 1000, 2000, 3000]);
    expect(result.durationMs).toBe(3060);
    expect(countOf(out, [0xa3, 0x90, 0x81])).toBe(153);
  });

  it('hands back anything it does not fully understand', async () => {
    const cases: [string, Blob][] = [
      ['empty', new Blob([])],
      ['not EBML', blobOf(new Uint8Array(512).fill(0x5a))],
      ['header with no clusters', blobOf(concat([EBML_HEADER, SEGMENT_HEADER, INFO, TRACKS]))],
      ['cut off before the first whole block', blobOf(concat([
        EBML_HEADER, SEGMENT_HEADER, INFO, TRACKS, cluster(0, 1).subarray(0, 20),
      ]))],
      ['damaged far from the end', (() => {
        const { bytes } = recorderWebm(4000);
        const damaged = bytes.slice();
        const firstBlock = damaged.length - recorderWebm(4000).clusterRegion.length + 12 + 3;
        damaged[firstBlock] = 0x4d; // no longer an element a cluster may hold
        return blobOf(damaged);
      })()],
    ];
    for (const [name, input] of cases) {
      const result = await makeWebmSeekable(input);
      expect(result.changed, name).toBe(false);
      expect(result.blob, name).toBe(input); // the very same object, not a copy
      expect(result.reason, name).toBeTruthy();
    }
  });
});
