import {
  BlobSource, BufferTarget, Conversion, Input, MP4, Mp4OutputFormat, Output, WEBM, WebMOutputFormat,
} from 'mediabunny';

/** Copy compressed frames locally before the composer can start its draft upload. */
export async function silentCameraVideo(recording: Blob): Promise<Blob> {
  const input = new Input({ source: new BlobSource(recording), formats: [WEBM, MP4] });
  try {
    const webm = (await input.getFormat()) === WEBM;
    const target = new BufferTarget();
    const output = new Output({ target, format: webm ? new WebMOutputFormat() : new Mp4OutputFormat() });
    const conversion = await Conversion.init({
      input, output, audio: { discard: true }, copy: { mode: 'forced' },
    });
    if (!conversion.isValid || !conversion.utilizedTracks.every(track => track.isVideoTrack())) {
      throw new Error('Unsupported camera recording');
    }
    await conversion.execute();
    if (!target.buffer?.byteLength) throw new Error('Empty camera recording');
    return new Blob([target.buffer], { type: webm ? 'video/webm' : 'video/mp4' });
  } finally {
    input.dispose();
  }
}
