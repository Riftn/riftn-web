import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import type { GameLobby } from '@/hooks/use-game-lobbies';
import { buildAvatarUrl, buildAvatarCdnFallbackUrl } from '@/lib/media-url';
import '@/styles/live-ripple.css';

export function lobbyFace(room: GameLobby) {
  return (room.hostAvatar && buildAvatarUrl(room.hostAddress, room.hostAvatar))
    || buildAvatarCdnFallbackUrl(room.hostAddress, undefined) || undefined;
}

export function useLobbyDetails(rooms: GameLobby[]) {
  const { t } = useTranslation();
  const [code, select] = useState<string | null>(null);
  const room = rooms.find(entry => entry.code === code);
  const full = room && room.players >= room.max;
  const details = room && (
    <Dialog open onOpenChange={open => { if (!open) select(null); }}>
      <DialogContent className="max-w-sm">
        <DialogTitle>Chartopia</DialogTitle>
        <img className="w-full h-28 rounded-xl object-contain bg-black" alt="" src="/arcade/chartopia-brand-v1.webp" />
        <DialogDescription className="break-words">
          {room.name} · {room.host} · {room.players}/{room.max}
        </DialogDescription>
        {full ? <p>{t('arcade.lobbyFull', { defaultValue: 'Lobby full' })}</p> : (
          <a className="rounded-xl bg-emerald-300 text-black p-3 font-semibold text-center" href={`/arcade/trenchstar?lobby=${room.code}`}>
            {t('arcade.joinLobby', { defaultValue: 'Join lobby' })}
          </a>
        )}
      </DialogContent>
    </Dialog>
  );
  return { select, details };
}
