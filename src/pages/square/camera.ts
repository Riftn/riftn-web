import { openCanvasOutput, openFrameSource } from '@/lib/livepeer/track-frames';
import { createPersonSegmenter } from '@/lib/studio/segmenter';

/**
 * Your camera as a hologram sees it. The person is cut out here, on the host's
 * own device, so the room behind them never leaves it. What goes out is one
 * ordinary video: the person on the left half, the shape of them on the right.
 */
const WIDE = 480, TALL = 720, FPS = 24;

export type HoloCamera = Awaited<ReturnType<typeof openHoloCamera>>;

const canvasOf = (width: number, height: number) => {
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  return { canvas, ctx: canvas.getContext('2d', { alpha: true })! };
};

export async function openHoloCamera(facing: 'user' | 'environment' = 'user') {
  const camera = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: FPS, max: 30 } },
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  const quit = () => camera.getTracks().forEach(track => track.stop());
  const cutter = await createPersonSegmenter().catch(error => { quit(); throw error; });
  const picture = canvasOf(WIDE * 2, TALL), person = canvasOf(WIDE, TALL), shape = canvasOf(256, 256), small = canvasOf(WIDE, TALL / 2);
  picture.ctx.fillRect(0, 0, WIDE * 2, TALL);
  let source = openFrameSource(camera.getVideoTracks()[0]), stopped = false, before = 0, mask: ImageData | undefined, seen = false;
  const output = openCanvasOutput(picture.canvas, FPS);

  const draw = () => {
    const now = performance.now(), image = source.image(), { w, h } = source.size();
    if (stopped || !image || !w || !h || now - before < 1000 / FPS - 6) return;
    before = now;
    // The middle of the camera, as tall as it goes.
    const scale = Math.max(WIDE / w, TALL / h), cw = WIDE / scale, ch = TALL / scale;
    person.ctx.globalCompositeOperation = 'source-over';
    person.ctx.drawImage(image, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, WIDE, TALL);
    let share = 0;
    cutter.segment(person.canvas, now, (confidence, mw, mh) => {
      if (!mask || mask.width !== mw || mask.height !== mh) { mask = new ImageData(mw, mh); mask.data.fill(255); shape.canvas.width = mw; shape.canvas.height = mh; }
      const { data } = mask;
      for (let i = 0; i < confidence.length; i++) {
        // Steadies the edge between one frame and the next.
        data[i * 4 + 3] = data[i * 4 + 3] * 0.35 + confidence[i] * 255 * 0.65;
        share += confidence[i];
      }
      share /= confidence.length;
    });
    if (!mask) return;
    seen = share > 0.03;
    shape.ctx.putImageData(mask, 0, 0);
    person.ctx.globalCompositeOperation = 'destination-in';
    // Twice over, so the colour runs a little past the edge the shape draws.
    person.ctx.drawImage(shape.canvas, -4, -4, WIDE + 8, TALL + 8);
    picture.ctx.fillStyle = '#000'; picture.ctx.fillRect(0, 0, WIDE * 2, TALL);
    picture.ctx.drawImage(person.canvas, 0, 0); picture.ctx.drawImage(shape.canvas, WIDE, 0, WIDE, TALL);
    output.push();
  };
  const wire = () => { source.onFrame(draw); };
  wire();
  // Sources that do not call back are read on a clock.
  const timer = setInterval(draw, 1000 / FPS);

  return {
    canvas: picture.canvas, video: output.track, audio: camera.getAudioTracks()[0] as MediaStreamTrack | undefined,
    /** Whether there is a person in the picture. */
    get seen() { return seen; },
    mic(on: boolean) { camera.getAudioTracks().forEach(track => { track.enabled = on; }); },
    async flip(next: 'user' | 'environment') {
      const old = camera.getVideoTracks()[0];
      old.stop(); // Phones open one camera at a time.
      const fresh = (await navigator.mediaDevices.getUserMedia({ video: { facingMode: next, width: { ideal: 1280 }, height: { ideal: 720 } } })).getVideoTracks()[0];
      if (stopped) { fresh.stop(); return; }
      source.stop(); camera.removeTrack(old); camera.addTrack(fresh); source = openFrameSource(fresh); wire();
    },
    /** A small still for everyone too far away for the video. */
    still: () => new Promise<ArrayBuffer | null>(resolve => {
      small.ctx.drawImage(picture.canvas, 0, 0, WIDE, TALL / 2);
      small.canvas.toBlob(blob => { if (blob) void blob.arrayBuffer().then(resolve); else resolve(null); }, 'image/jpeg', 0.72);
    }),
    stop() {
      if (stopped) return;
      stopped = true; clearInterval(timer); source.stop(); output.stop(); quit(); cutter.close();
    },
  };
}
