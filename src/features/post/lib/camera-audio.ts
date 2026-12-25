import {
  BlobSource, Conversion, Input, MATROSKA, MkvOutputFormat, MP4, Mp4OutputFormat, Output, QTFF, StreamTarget, WEBM, WebMOutputFormat,
  type StreamTargetChunk,
} from 'mediabunny';

/**
 * The same video without its sound track. The compressed frames are copied as
 * they are, on this device, so the picture is untouched and the sound never
 * leaves it. Works for camera recordings and for files picked from a gallery;
 * throws when the file can't be read, so nobody posts sound by accident.
 *
 * Written out in parts instead of one block of memory: a long phone video can
 * be more than a browser tab may hold at once.
 */
export async function silentCameraVideo(recording: Blob): Promise<Blob> {
  const input = new Input({ source: new BlobSource(recording), formats: [WEBM, MATROSKA, QTFF, MP4] });
  try {
    const source = await input.getFormat();
    const kind = source === WEBM ? 'video/webm' : source === MATROSKA ? 'video/x-matroska' : 'video/mp4';
    let out = new Blob([]);
    let parts: BlobPart[] = [];
    let held = 0;
    const settle = () => { if (parts.length) { out = new Blob([out, ...parts]); parts = []; held = 0; } };
    const target = new StreamTarget(new WritableStream<StreamTargetChunk>({
      write({ data, position }) {
        // Nearly always the end of the file; sizes in the header are filled in afterwards.
        if (position === out.size + held) {
          parts.push(data.slice());
          held += data.byteLength;
          if (held > 32 * 1024 * 1024) settle();
          return;
        }
        settle();
        out = new Blob([out.slice(0, position), data.slice(), out.slice(position + data.byteLength)]);
      },
    }), { chunked: true });
    const output = new Output({
      target,
      format: source === WEBM ? new WebMOutputFormat() : source === MATROSKA ? new MkvOutputFormat() : new Mp4OutputFormat({ fastStart: false }),
    });
    const conversion = await Conversion.init({
      input, output, audio: { discard: true }, copy: { mode: 'forced' },
    });
    if (!conversion.isValid || !conversion.utilizedTracks.length || !conversion.utilizedTracks.every(track => track.isVideoTrack())) {
      throw new Error('Unsupported video');
    }
    await conversion.execute();
    settle();
    if (!out.size) throw new Error('Empty video');
    return new Blob([out], { type: kind });
  } finally {
    input.dispose();
  }
}

/** `silentCameraVideo` for an attached file, keeping its name. */
export async function silentVideoFile(file: File): Promise<File> {
  const silent = await silentCameraVideo(file);
  const ext = silent.type === 'video/webm' ? 'webm' : silent.type === 'video/mp4' ? 'mp4' : 'mkv';
  return new File([silent], `${file.name.replace(/\.[^.]*$/, '') || 'video'}.${ext}`, { type: silent.type, lastModified: file.lastModified });
}
