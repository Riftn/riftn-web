import { useTranslation as _useCopy } from 'react-i18next';
/**
 * StageReactions - the heart key in a Stage's control bar and the emoji
 * strip it opens, plus the floating reactions everyone sees.
 * Broadcasts reactions to all participants via Supabase realtime.
 * Also exposes the last reaction per wallet for avatar overlays.
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import { Heart } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
  const [open, setOpen] = useState(false);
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

      {/* The emoji strip, straight above the control bar it opens from. */}
      {open && (
        <div className="absolute bottom-full inset-x-0 z-10 px-3 pb-2">
          <div data-stage-reaction-strip className="mx-auto flex max-w-2xl items-center gap-2 overflow-x-auto rounded-xl border border-white/10 bg-black/90 p-2 backdrop-blur-[24px] [scrollbar-width:none]">
            {REACTIONS.map(r => (
              <button
                key={r.id}
                type="button"
                onClick={() => sendReaction(r.emoji)}
                disabled={cooldown}
                className={cn(
                  "h-11 w-11 shrink-0 grow rounded-[10px] flex items-center justify-center text-xl",
                  "bg-white/[0.07] border border-white/[0.12] active:scale-90 transition-transform [@media(hover:hover)]:hover:bg-white/20",
                  cooldown && "opacity-40",
                )}
              >
                {r.emoji}
              </button>
            ))}
          </div>
        </div>
      )}

      <Button
        onClick={() => setOpen(v => !v)}
        size="lg"
        aria-expanded={open}
        aria-label={_copy("copy.8a7ede6b5f07", { defaultValue: "Reactions" })}
        title={_copy("copy.8a7ede6b5f07", { defaultValue: "Reactions" })}
        className={cn(
          "rounded-[10px] w-11 h-11 p-0 shrink-0 backdrop-blur-md border border-white/10 hover:bg-white/20 text-white",
          open ? "bg-white/20" : "bg-white/10",
        )}
      >
        <Heart className="w-5 h-5" />
      </Button>
    </>
  );
}
