import { BufferSource, BufferTarget, CanvasSource, EncodedAudioPacketSource, EncodedPacketSink, getFirstEncodableVideoCodec, Input, MP4, Mp4OutputFormat, Output } from 'mediabunny';
import type { YearSlide } from './year';
import { FILM, layYearPage, pageMarks, shadeTop, sheet, stagePage, W, type LaidPage, type YearFrame } from './year-card';
import { FILM_PAGE } from './year-film-picks';
import { monoReady, YearWorld } from './year-world';

const FPS = 30;
const PAGE_FRAMES = FILM_PAGE * FPS;
/** A turn from one page into the next, in seconds. */
const TURN = 1.2;
/** Long enough for everything on a page to have come to rest. */
const RESTED = 5;
const BITRATE = 5_000_000;

/**
 * Midnight for videos, ready to be copied in without encoding a sound, which not every phone's browser can.
 * It starts where the song is at its fullest. A page lasts two bars, exactly PAGE packets, so a turn is always on the beat.
 * After the twelve pages it can fill come twelve endings of SEGMENT packets, one for each length: LEAD packets
 * of the song as it is, so the cut can't be heard, and then TAIL packets fading out.
 */
const SONG = '/year/midnight-video-1.m4a';
const [PAGE, MOST, TAIL, LEAD, SEGMENT] = [225, 12, 75, 3, 80];

/** Which packets of the song a video of this many pages is made of. The first one only warms the decoder up. */
export function songPackets(pages: number): number[] {
  const all = pages * PAGE;
  const cut = all - TAIL;
  const ending = MOST * PAGE + (pages - 1) * SEGMENT + LEAD;
  return Array.from({ length: all }, (_, i) => (i <= cut ? i : ending + i - cut));
}

const between = (v: number, a: number, b: number) => Math.min(1, Math.max(0, (v - a) / (b - a)));
/** Lets the page breathe: the bar moves and Cancel can be pressed. */
const breathe = () => new Promise<void>(done => { window.setTimeout(done, 0); });

async function songOf(signal: AbortSignal) {
  const res = await fetch(SONG, { signal });
  if (!res.ok) throw new Error(`Song ${res.status}`);
  const input = new Input({ source: new BufferSource(await res.arrayBuffer()), formats: [MP4] });
  const track = await input.getPrimaryAudioTrack();
  const decoderConfig = await track?.getDecoderConfig();
  if (!track || !decoderConfig) throw new Error('No song');
  const packets = [];
  for await (const packet of new EncodedPacketSink(track).packets()) packets.push(packet);
  return { packets, decoderConfig };
}

/** The chosen pages as one video, in the order they were chosen. Null when it was called off. */
export async function makeYearFilm(slides: YearSlide[], frame: YearFrame, { music, onProgress, signal }: { music: boolean; onProgress: (done: number) => void; signal: AbortSignal }): Promise<File | null> {
  const codec = await getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9'], { width: W, height: FILM.h, bitrate: BITRATE });
  if (!codec) throw new Error('No video encoder');
  await monoReady();
  const song = music ? await songOf(signal) : null;
  const pages: LaidPage[] = [];
  for (const slide of slides) {
    if (signal.aborted) return null;
    pages.push(await layYearPage(slide, frame, FILM));
  }
  const world = YearWorld.make();
  if (!world) throw new Error('No scene');

  const out = sheet(FILM);
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  try {
    const video = new CanvasSource(out.canvas, { codec, bitrate: BITRATE, keyFrameInterval: 2 });
    output.addVideoTrack(video, { frameRate: FPS });
    const audio = song && new EncodedAudioPacketSource('aac');
    if (audio) output.addAudioTrack(audio);
    await output.start();

    /** Songs and frames go in side by side, so neither waits for the other in memory. */
    const packets = song ? songPackets(slides.length) : [];
    let sung = 0;
    const sing = async (until: number) => {
      if (!song || !audio) return;
      const { sampleRate } = song.decoderConfig;
      const length = 1024 / sampleRate;
      for (; sung < packets.length && sung * length < until; sung++) {
        await audio.add(song.packets[packets[sung]].clone({ timestamp: sung * length, duration: length }), sung ? undefined : { decoderConfig: song.decoderConfig });
      }
    };

    const total = pages.length * PAGE_FRAMES;
    for (const [n, page] of pages.entries()) {
      const before = pages[n - 1];
      if (before) world.leave();
      stagePage(world, page);
      if (before) {
        world.mark(pageMarks(page, RESTED));
        world.aim(1);
      }
      const hold = world.hold;
      const still = page.type === 'clock' || page.type === 'stayed' || page.type === 'badge';
      for (let i = 0; i < PAGE_FRAMES; i++) {
        if (signal.aborted) return null;
        const at = n * PAGE_FRAMES + i;
        const age = i / FPS;
        const p = before ? age / TURN : 1;
        const turning = p < 1;
        if (!turning && world.turning) world.arrive();
        // Half as often while pages turn, when only what has landed shows.
        if (!turning || i % 2 === 0) world.mark(pageMarks(page, before ? RESTED + age : age));
        const near = turning ? (1 - p) ** 2 * 0.5 : before ? 0 : (1 - Math.min(1, age / 1.4)) ** 3;
        if (!still) world.hold = { spot: hold.spot, at: [hold.at[0] - Math.sin(age * 0.5) * 0.027, hold.at[1] - (Math.cos(age * 0.37) - 1) * 0.022] };
        world.draw(0.3 + at / FPS / 8 - near * 0.4, before ? 1.15 : Math.min(1.15, age / 0.65), 1 + near * 1.6 + (still ? 0 : 0.05 * Math.sin(age * 0.6)), null, null,
          turning ? { p, way: 1, y: FILM.h / 2, zoom: 1 - 0.45 * p ** 2 } : null);
        out.drawImage(world.canvas, 0, -FILM.top);
        shadeTop(out, FILM);
        if (turning && before) {
          out.globalAlpha = 1 - between(p, 0.02, 0.3);
          out.drawImage(before.words, 0, -FILM.top);
        }
        out.globalAlpha = before ? between(p, 0.62, 0.95) : between(age, 0.25, 0.8);
        out.drawImage(page.words, 0, -FILM.top);
        out.globalAlpha = 1;
        await video.add(at / FPS, 1 / FPS);
        await sing((at + 1) / FPS);
        if (at % 6 === 0) {
          onProgress(at / total);
          await breathe();
        }
      }
    }
    await sing(Infinity);
    await output.finalize();
    const { buffer } = output.target;
    if (!buffer) throw new Error('No video');
    onProgress(1);
    return new File([buffer], `riftn-${frame.year}.mp4`, { type: 'video/mp4' });
  } finally {
    world.dispose();
    if (output.state !== 'finalized') await output.cancel().catch(() => {});
  }
}
