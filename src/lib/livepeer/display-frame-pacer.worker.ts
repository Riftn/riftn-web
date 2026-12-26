const FRAME_GAP_MS = 200;
/** How often the main thread hears how the pump is doing (see display-frame-pacer). */
const STATS_EVERY_MS = 5000;
// Leave room for delivery jitter so a repeat stays behind live capture.
const REPEAT_HEADROOM_MS = 50;

type FrameMessage =
  | {
      type: 'start';
      readable: ReadableStream<VideoFrame>;
      writable: WritableStream<VideoFrame>;
      enabled: boolean;
    }
  | { type: 'enabled'; enabled: boolean };

let enabled = false;
let lastFrame: VideoFrame | undefined;

function clearFrame() {
  lastFrame?.close();
  lastFrame = undefined;
}

async function forwardFrames(readable: ReadableStream<VideoFrame>, writable: WritableStream<VideoFrame>) {
  const reader = readable.getReader();
  const writer = writable.getWriter();
  let lastSentAt = 0;
  let lastTimestamp = -Infinity;
  let lastCaptureAt = 0;
  let lastCaptureTimestamp = 0;
  let previousSourceTimestamp: number | undefined;
  let timestampOffset = 0;
  let writing = false;
  let failed = false;
  // The newest capture that arrived while a write was in flight. Sent as soon
  // as that write lands instead of being dropped: dropping every frame that
  // overlapped a slow write turned a steady 30 or 60 fps into uneven judder.
  let waiting: VideoFrame | undefined;
  // What the pump did since the last report: frames in from the capture,
  // frames out to the sender, repeats of a held frame, and how long each
  // hand-over to the sender took. A host's "starved" report carries these, so
  // a slow capture and a slow hand-over can be told apart.
  let stats = { captured: 0, sent: 0, repeats: 0, writeMs: 0, writeMaxMs: 0 };
  let statsSince = performance.now();

  function send(frame: VideoFrame) {
    writing = true;
    lastSentAt = performance.now();
    const startedAt = lastSentAt;
    lastTimestamp = frame.timestamp;
    void writer.write(frame).catch(() => {
      failed = true;
      void reader.cancel().catch(() => undefined);
    }).finally(() => {
      const took = performance.now() - startedAt;
      stats.sent++;
      stats.writeMs += took;
      stats.writeMaxMs = Math.max(stats.writeMaxMs, took);
      frame.close();
      writing = false;
      const next = waiting;
      waiting = undefined;
      if (next && !failed && enabled && next.timestamp > lastTimestamp) send(next);
      else next?.close();
    });
  }

  const repeat = setInterval(() => {
    const now = performance.now();
    if (now - statsSince >= STATS_EVERY_MS) {
      const seconds = (now - statsSince) / 1000;
      self.postMessage({
        type: 'stats',
        inFps: Math.round((stats.captured / seconds) * 10) / 10,
        outFps: Math.round((stats.sent / seconds) * 10) / 10,
        repeats: stats.repeats,
        avgWriteMs: stats.sent ? Math.round(stats.writeMs / stats.sent) : 0,
        maxWriteMs: Math.round(stats.writeMaxMs),
      });
      stats = { captured: 0, sent: 0, repeats: 0, writeMs: 0, writeMaxMs: 0 };
      statsSince = now;
    }
    if (!lastFrame || writing || failed || now - Math.max(lastSentAt, lastCaptureAt) < FRAME_GAP_MS) return;
    const timestamp = lastCaptureTimestamp + Math.round((now - lastCaptureAt - REPEAT_HEADROOM_MS) * 1000);
    if (timestamp > lastTimestamp) {
      stats.repeats++;
      send(new VideoFrame(lastFrame, { timestamp }));
    }
  }, FRAME_GAP_MS);

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      let frame = value;
      stats.captured++;
      if (!enabled) {
        frame.close();
        continue;
      }
      const sourceTimestamp = frame.timestamp;
      if (previousSourceTimestamp !== undefined && sourceTimestamp < previousSourceTimestamp) {
        // A restarted capture clock may be far behind the repeats already sent.
        // Rebase it once so the new frames can resume at their original cadence.
        const elapsed = Math.max(1, Math.round((performance.now() - lastSentAt) * 1000));
        timestampOffset = Math.max(timestampOffset, lastTimestamp + elapsed - sourceTimestamp);
      }
      previousSourceTimestamp = sourceTimestamp;
      if (timestampOffset !== 0) {
        const adjusted = new VideoFrame(frame, { timestamp: sourceTimestamp + timestampOffset });
        frame.close();
        frame = adjusted;
      }
      clearFrame();
      lastFrame = frame.clone();
      lastCaptureAt = performance.now();
      lastCaptureTimestamp = frame.timestamp;
      if (frame.timestamp <= lastTimestamp) {
        // A repeat can cover a late frame. Stop repeating while capture is
        // active again and let the next frames keep their original timing.
        frame.close();
        continue;
      }
      if (writing) {
        waiting?.close();
        waiting = frame;
        continue;
      }
      send(frame);
    }
  } finally {
    clearInterval(repeat);
    clearFrame();
    waiting?.close();
    waiting = undefined;
    await writer.close().catch(() => undefined);
  }
}

self.onmessage = ({ data }: MessageEvent<FrameMessage>) => {
  enabled = data.enabled;
  if (data.type === 'start') {
    // Any exit means this worker can no longer supply video to the sender.
    const reportClosed = () => self.postMessage('closed');
    void forwardFrames(data.readable, data.writable).then(reportClosed, reportClosed);
  } else if (!enabled) {
    clearFrame();
  }
};

export {};
