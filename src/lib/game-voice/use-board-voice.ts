import { useEffect } from 'react';
import type { Socket } from 'socket.io-client';
import { DEHUB_API_BASE, getAuthToken } from '@/lib/api/dehub/core';
import { gameVoice, type VoiceRoster, type VoiceVolumes } from './game-voice';

/** Asking again after the server was busy or unreachable. */
const AGAIN_MS = 4000, TRIES = 5;

/** Puts the two players of a live board match in one voice room for as long as it is on screen. */
export function useBoardVoice(match: string | null) {
  useEffect(() => {
    if (!match || !getAuthToken()) return;
    let socket: Socket | undefined, gone = false, timer: ReturnType<typeof setTimeout> | undefined;
    const sit = async (tries: number) => {
      const reply: { ok?: boolean; error?: string } = await socket!.timeout(8000).emitWithAck('sit', { match }).catch(() => ({ error: 'away' }));
      if (gone || reply.ok || !socket!.connected || tries <= 1) return;
      if (reply.error === 'away' || reply.error === 'slow') timer = setTimeout(() => void sit(tries - 1), AGAIN_MS);
    };
    void import('socket.io-client').then(({ io }) => {
      if (gone) return;
      socket = io(DEHUB_API_BASE + '/board', { auth: give => give({ token: getAuthToken() }), transports: ['websocket', 'polling'] });
      socket.on('connect', () => { clearTimeout(timer); void sit(TRIES); });
      socket.on('voice', (roster: VoiceRoster) => gameVoice.roster(roster, true));
      socket.on('vol', (volumes: VoiceVolumes) => gameVoice.volumes(volumes));
    }).catch(() => undefined);
    return () => { gone = true; clearTimeout(timer); socket?.disconnect(); gameVoice.roster(null); };
  }, [match]);
}
