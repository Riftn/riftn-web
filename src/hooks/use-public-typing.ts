import { useCallback, useEffect, useRef, useState } from 'react';
import { emitLiveChatTyping, onLiveChatTyping } from '@/lib/api/dehub/socket';
import { liveTypers, TYPING_TTL_MS } from '@/lib/community-typing';

const HEARTBEAT_MS = 2000;
const IDLE_MS = 5000;

/** Who is typing in a public chat room, and telling the room that you are. */
export function usePublicTyping(roomId: string | null | undefined, me?: string | null) {
  const [names, setNames] = useState<string[]>([]);
  const idle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastSent = useRef<number | null>(null);

  const stop = useCallback(() => {
    clearTimeout(idle.current);
    if (lastSent.current === null) return;
    lastSent.current = null;
    if (roomId) emitLiveChatTyping(roomId, false);
  }, [roomId]);

  const onTypingActivity = useCallback((hasText: boolean) => {
    if (!roomId || !me) return;
    if (!hasText) {
      stop();
      return;
    }
    const now = Date.now();
    if (lastSent.current === null || now - lastSent.current >= HEARTBEAT_MS) {
      lastSent.current = now;
      emitLiveChatTyping(roomId, true);
    }
    clearTimeout(idle.current);
    idle.current = setTimeout(stop, IDLE_MS);
  }, [roomId, me, stop]);

  useEffect(() => {
    if (!roomId) return;
    const typers = new Map<string, { name: string; at: number }>();
    // The same names keep the same list, so a heartbeat doesn't redraw the chat.
    const show = () => setNames((prev) => {
      const next = liveTypers(typers, me);
      return next.length === prev.length && next.every((name, i) => name === prev[i]) ? prev : next;
    });
    const timers = new Map<string, ReturnType<typeof setTimeout>>();
    const drop = (address: string) => {
      clearTimeout(timers.get(address));
      timers.delete(address);
      typers.delete(address);
      show();
    };
    const off = onLiveChatTyping(roomId, ({ address, name, typing }) => {
      if (!typing) {
        drop(address);
        return;
      }
      typers.set(address, { name, at: Date.now() });
      clearTimeout(timers.get(address));
      timers.set(address, setTimeout(() => drop(address), TYPING_TTL_MS));
      show();
    });
    window.addEventListener('blur', stop);
    return () => {
      off();
      window.removeEventListener('blur', stop);
      timers.forEach(clearTimeout);
      setNames([]);
      stop();
    };
  }, [roomId, me, stop]);

  return { typingNames: names, onTypingActivity };
}
