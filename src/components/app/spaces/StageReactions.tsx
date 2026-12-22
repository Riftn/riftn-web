import { useTranslation as _useCopy } from 'react-i18next';
/**
 * StageReactions - Floating emoji reactions for live Stages
 * Broadcasts reactions to all participants via Supabase realtime.
 * Also exposes the last reaction per wallet for avatar overlays.
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import { Smile } from 'lucide-react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { useAuth } from '@/contexts/AuthContext';
import { noteCrowdReaction, readCrowdEnergy } from '@/lib/stage-crowd-energy';

const REACTIONS = [
  { id: 'heart', emoji: '❤️' },
  { id: 'fire', emoji: '🔥' },
  { id: 'clap', emoji: '👏' },
  { id: 'party', emoji: '🎉' },
  { id: 'rocket', emoji: '🚀' },
  { id: 'cold', emoji: '🥶' },
  { id: 'thumbsup', emoji: '👍' },
  { id: 'thumbsdown', emoji: '👎' },
  { id: 'poop', emoji: '💩' },
];

interface FloatingReaction {
  id: number;
  emoji: string;
  x: number;
  scale: number;
  duration: number;
}

let reactionCounter = 0;

// Map of wallet address → emoji (for avatar overlays)
export type AvatarReactions = Record<string, string>;

interface StageReactionsProps {
  spaceId: string;
  onAvatarReaction?: (reactions: AvatarReactions) => void;
}

export function StageReactions({ spaceId, onAvatarReaction }: StageReactionsProps) {
  const { t: _copy } = _useCopy();
  const { walletAddress } = useAuth();
  const [floating, setFloating] = useState<FloatingReaction[]>([]);
  const [cooldown, setCooldown] = useState(false);
  const cooldownRef = useRef(false);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const avatarReactionsRef = useRef<AvatarReactions>({});
  const avatarTimeoutsRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const setAvatarReaction = useCallback((wallet: string, emoji: string) => {
    if (avatarTimeoutsRef.current[wallet]) {
      clearTimeout(avatarTimeoutsRef.current[wallet]);
    }
    avatarReactionsRef.current = { ...avatarReactionsRef.current, [wallet]: emoji };
    onAvatarReaction?.({ ...avatarReactionsRef.current });

    avatarTimeoutsRef.current[wallet] = setTimeout(() => {
      const { [wallet]: _, ...rest } = avatarReactionsRef.current;
      avatarReactionsRef.current = rest;
      onAvatarReaction?.({ ...rest });
    }, 3000);
  }, [onAvatarReaction]);

  const spawnFloating = useCallback((emoji: string) => {
    const id = ++reactionCounter;
    // Spread across the full width (0-100%) — more reactions = more coverage
    const x = Math.random() * 100;
    // Randomize size for visual variety; a hotter room throws bigger ones.
    const scale = (0.8 + Math.random() * 0.6) * (1 + readCrowdEnergy(spaceId).score / 160);
    // Slight speed variation
    const duration = 1.8 + Math.random() * 0.8;
    setFloating(prev => [...prev, { id, emoji, x, scale, duration }]);
    setTimeout(() => {
      setFloating(prev => prev.filter(r => r.id !== id));
    }, duration * 1000);
  }, [spaceId]);

  // Subscribe to reactions channel
  useEffect(() => {
    if (!spaceId) return;

    const channel = supabase
      .channel(`stage-reactions:${spaceId}`)
      .on('broadcast', { event: 'reaction' }, ({ payload }) => {
        if (payload?.emoji) {
          noteCrowdReaction(spaceId, payload.emoji);
          spawnFloating(payload.emoji);
          if (payload.wallet) {
            setAvatarReaction(payload.wallet, payload.emoji);
          }
        }
      })
      .subscribe();

    channelRef.current = channel;

    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
      Object.values(avatarTimeoutsRef.current).forEach(clearTimeout);
    };
  }, [spaceId, spawnFloating, setAvatarReaction]);

  const sendReaction = useCallback((emoji: string) => {
    if (cooldownRef.current) return;

    cooldownRef.current = true;
    setCooldown(true);
    setTimeout(() => {
      cooldownRef.current = false;
      setCooldown(false);
    }, 300);

    noteCrowdReaction(spaceId, emoji);
    spawnFloating(emoji);
    if (walletAddress) {
      setAvatarReaction(walletAddress, emoji);
    }

    if (channelRef.current) {
      channelRef.current.send({
        type: 'broadcast',
        event: 'reaction',
        payload: { emoji, wallet: walletAddress },
      }).catch(() => {});
    }
  }, [spaceId, spawnFloating, walletAddress, setAvatarReaction]);

  return (
    <>
      {/* Floating reactions — spread across full stage width */}
      {floating.length > 0 && (
        // Pinned to the sheet, just above its control bar. Anchored to the
        // scrolling content it rose from the very bottom of the page, which
        // on a phone is far below anything on screen.
        <div className="fixed inset-x-0 bottom-[76px] z-10 pointer-events-none overflow-hidden" style={{ height: 240 }}>
          {floating.map(r => (
            <span
              key={r.id}
              className="absolute bottom-0 animate-float-up"
              style={{
                left: `${r.x}%`,
                fontSize: `${r.scale * 1.5}rem`,
                animationDuration: `${r.duration}s`,
                opacity: 0.9,
              }}
            >
              {r.emoji}
            </span>
          ))}
        </div>
      )}

      {/* Reactions bento card */}
      <div className="max-lg:!order-5 p-3 bg-white/5 rounded-xl border border-white/10">
        <h3 className="text-sm font-medium text-white flex items-center gap-2 mb-2.5">
          <Smile className="w-4 h-4" />{_copy("copy.8a7ede6b5f07", { defaultValue: "Reactions" })}</h3>
        <div className="flex items-center gap-1.5 w-full">
          {REACTIONS.map(r => (
            <button
              key={r.id}
              onClick={() => sendReaction(r.emoji)}
              disabled={cooldown}
              className={cn(
                "flex-1 h-9 rounded-md flex items-center justify-center text-lg",
                "bg-white/[0.07] hover:bg-white/20 active:scale-90 transition-all border border-white/[0.12]",
                "backdrop-blur-sm shadow-sm",
                cooldown && "opacity-40",
              )}
            >
              {r.emoji}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
