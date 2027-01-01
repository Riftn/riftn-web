import { supabase } from '@/integrations/supabase/client';

/** Longest side an event picture is uploaded at. */
export const EVENT_COVER_MAX_SIDE = 2048;

/**
 * Shrink a picked picture to at most EVENT_COVER_MAX_SIDE on its long side.
 * GIFs pass through (a re-encode drops the animation), PNG and WebP keep
 * their format, and anything that can't be decoded comes back as picked.
 */
export async function shrinkEventCover(file: File): Promise<File> {
  if (file.type === 'image/gif') return file;
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file);
    const { width, height } = bitmap;
    const scale = Math.min(1, EVENT_COVER_MAX_SIDE / Math.max(width, height));
    const lossless = file.type === 'image/png' || file.type === 'image/webp';
    // Lossless and already small: nothing to gain. Other small files are
    // still re-encoded so HEIC and odd types reach the bucket as JPEG.
    if (scale === 1 && (lossless || file.type === 'image/jpeg')) return file;
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, w, h);
    const type = lossless ? file.type : 'image/jpeg';
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));
    if (!blob) return file;
    const ext = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';
    const base = file.name.replace(/\.[^.]+$/, '') || 'event';
    return new File([blob], `${base}.${ext}`, { type });
  } catch {
    return file;
  } finally {
    bitmap?.close();
  }
}

/** Upload a cover picture to community-media and return its public URL. */
export async function uploadEventCover(file: File, folder: 'events' | 'list-covers' = 'events'): Promise<string> {
  const ready = await shrinkEventCover(file);
  const ext = ready.type === 'image/png' ? 'png'
    : ready.type === 'image/webp' ? 'webp'
    : ready.type === 'image/gif' ? 'gif'
    : 'jpg';
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage
    .from('community-media')
    .upload(path, ready, { cacheControl: '31536000', contentType: ready.type || 'image/jpeg', upsert: false });
  if (error) throw error;
  return supabase.storage.from('community-media').getPublicUrl(path).data.publicUrl;
}
