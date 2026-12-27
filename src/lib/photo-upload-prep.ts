/**
 * Getting a chat photo up reliably: big stills are redrawn smaller before
 * they go, and a bare 5xx from storage gets one more try.
 */

/** Longest side a chat photo is sent at; matches post photos in the app. */
export const PHOTO_UPLOAD_MAX_SIDE = 2048;
/** Photos under this go as picked. */
export const PHOTO_SHRINK_OVER = 1.5 * 1024 * 1024;

/**
 * Full-size phone photos and screenshots run to several MB, which is where
 * storage starts answering 500 and where chat size caps bite. Big stills are
 * redrawn at 2048px as JPEG; GIFs, small photos and anything the browser
 * cannot decode go as picked.
 */
export async function shrinkPhotoForUpload(file: File, shrinkOver = PHOTO_SHRINK_OVER): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.size <= shrinkOver) return file;
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    const scale = Math.min(1, PHOTO_UPLOAD_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (!blob || blob.size >= file.size) return file;
    const base = file.name.replace(/\.[^.]+$/, '') || 'photo';
    return new File([blob], `${base}.jpg`, { type: 'image/jpeg' });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** HTTP status behind an upload error, from fetch, storage or an edge function. */
export function uploadErrorStatus(error: unknown): number {
  const e = error as { status?: number | string; statusCode?: number | string; context?: { status?: number } } | null;
  const status = Number(e?.status ?? e?.statusCode ?? e?.context?.status);
  return Number.isFinite(status) && status > 0 ? status : 0;
}

/**
 * Storage answers a dropped or slow body with a bare 500; one retry after a
 * short pause clears most. Anything else fails straight away.
 */
export async function retryUploadOnce<T>(send: () => Promise<T>): Promise<T> {
  try {
    return await send();
  } catch (error) {
    if (uploadErrorStatus(error) < 500) throw error;
    await new Promise((resolve) => setTimeout(resolve, 1200));
    return send();
  }
}
