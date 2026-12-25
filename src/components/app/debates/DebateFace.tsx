/** One person's picture on the Debates board, with their first letter behind it. */
import { useState } from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { buildAvatarCdnFallbackUrl, buildAvatarUrl } from '@/lib/media-url';
import { personHandle, someone } from '@/lib/person-name';

export type DebatePerson = { wallet: string; username: string | null; avatar: string | null };

export function DebateFace({ person, size = 'h-9 w-9' }: { person: DebatePerson; size?: string }) {
  const [failed, setFailed] = useState(false);
  const src = failed
    ? buildAvatarCdnFallbackUrl(person.wallet, person.avatar ?? undefined)
    : (person.avatar ? buildAvatarUrl(person.wallet, person.avatar) || person.avatar : buildAvatarCdnFallbackUrl(person.wallet));
  return (
    <Avatar className={`${size} shrink-0`}>
      {src ? <AvatarImage src={src} alt="" onError={() => setFailed(true)} /> : null}
      <AvatarFallback className="bg-zinc-700 text-xs text-white">{personHandle(person, someone()).replace('@', '').charAt(0).toUpperCase()}</AvatarFallback>
    </Avatar>
  );
}
