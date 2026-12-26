/**
 * Round video notes: a short selfie clip (up to a minute) sent in a chat and
 * shown as a small circle that plays with sound when tapped.
 *
 * In direct chats it is an ordinary DM video carrying `mediaOptions.round`, so
 * an older client still plays it as a video. In group chats it is a
 * `video_note` line whose `image_url` is the clip.
 */
export const VIDEO_NOTE_SECONDS = 60;
export const VIDEO_NOTE_MESSAGE_TYPE = 'video_note';

/** MP4 first: it plays everywhere, iPhones included. WebM only where MP4 can't be recorded. */
export function pickVideoNoteMime(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  return [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1,mp4a',
    'video/mp4',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ].find(type => MediaRecorder.isTypeSupported?.(type));
}

export function videoNoteFile(chunks: Blob[], recorderType: string): File {
  const type = (recorderType || chunks.find(chunk => chunk.type)?.type || 'video/webm').split(';')[0].trim().toLowerCase();
  const ext = type === 'video/mp4' ? 'mp4' : type === 'video/quicktime' ? 'mov' : 'webm';
  return new File([new Blob(chunks, { type })], `video-note-${Date.now()}.${ext}`, { type });
}

export function formatNoteTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
