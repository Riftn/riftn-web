import type { ReactNode } from 'react';
import { isAllowedAttachment } from '@/lib/attachments';

export function PublicAttachment({ url, children }: { url: string; children: ReactNode }) {
  const path = url.split(/[?#]/)[0];
  const storage = import.meta.env.VITE_SUPABASE_URL || 'https://aigxuutjaqsywioxjefr.supabase.co';
  if (!path.startsWith(storage + '/storage/v1/object/public/chat-media/')) return <>{children}</>;
  if (/\.(mp4|mov|webm)$/i.test(path)) return <video controls playsInline preload="metadata" className="max-w-full max-h-64 rounded-lg" src={url} />;
  if (/\.(mp3|ogg|m4a|weba)$/i.test(path)) return <audio controls preload="none" className="max-w-full" src={url} />;
  if (!isAllowedAttachment(path)) return <>{children}</>;
  return <a className="block break-all underline" href={path + '?download'} target="_blank" rel="noopener noreferrer">
    {path.split('/').pop()?.replace(/^\d+-[a-z0-9]+-/, '')}
  </a>;
}
