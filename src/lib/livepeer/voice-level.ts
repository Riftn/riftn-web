/**
 * How loud a voice on a connection is right now, from nought to one, as the
 * connection measures it itself. It needs no audio context, so it cannot
 * disturb what is playing or being recorded. A voice you have muted reads as
 * nought, because the browser does not unpack sound that nobody hears.
 */
export async function voiceLevel(end: RTCRtpReceiver | RTCRtpSender | undefined): Promise<number> {
  let level = 0;
  (await end?.getStats())?.forEach((one: { type: string; kind?: string; audioLevel?: number }) => {
    if ((one.type === 'inbound-rtp' || one.type === 'media-source') && one.kind === 'audio') level = one.audioLevel ?? 0;
  });
  return level;
}
