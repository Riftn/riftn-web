import { useTranslation as _useCopy } from 'react-i18next';
/**
 * StageReactions - the heart key in a Stage's control bar, plus the floating
 * reactions everyone sees. Works like the one on a live: every tap sends a
 * heart, holding it (or resting a mouse on it) opens the other emoji, and the
 * strip stays up for more taps until a tap anywhere else.
 * Broadcasts reactions to all participants via Supabase realtime.
 * Also exposes the last reaction per wallet for avatar overlays.
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import { Heart } from 'lucide-react';
import { useReactionTray } from '@/hooks/use-reaction-tray';
import { Button } from '@/components/ui/button';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { useAuth } from '@/contexts/AuthContext';
import { noteCrowdReaction, readCrowdEnergy } from '@/lib/stage-crowd-energy';
import { MAX_FLOATING_REACTIONS, readReaction, STAGE_REACTIONS } from '@/lib/stage-room-messages';

interface FloatingReaction {
  id: number;
  emoji: string;
  x: number;
  scale: number;
  duration: number;
}

/** Fast tapping still counts, up to about what the room's channel carries. */
const TAP_GAP_MS = 120;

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
  const tray = useReactionTray(true);
  const area = useRef<HTMLSpanElement>(null);
  const heart = useRef<HTMLSpanElement>(null);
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
    setFloating(prev => [...prev.slice(1 - MAX_FLOATING_REACTIONS), { id, emoji, x, scale, duration }]);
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
        const reaction = readReaction(payload);
        if (!reaction) return;
        noteCrowdReaction(spaceId, reaction.emoji);
        spawnFloating(reaction.emoji);
        if (reaction.wallet) setAvatarReaction(reaction.wallet, reaction.emoji);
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
    setTimeout(() => { cooldownRef.current = false; }, TAP_GAP_MS);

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

  const { open, close } = tray;
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!area.current?.contains(event.target as Node)) close();
    };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [open, close]);

  const sendHeart = () => {
    if (tray.consumePress()) return;
    sendReaction(STAGE_REACTIONS[0].emoji);
    heart.current?.animate?.([{ transform: 'scale(1.22)' }, { transform: 'scale(1)' }], { duration: 220, easing: 'cubic-bezier(0.25,0.8,0.25,1)' });
  };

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

      <span ref={area} {...tray.areaProps} className="contents">
        {open && (
          <span className="absolute inset-x-0 bottom-full z-10 block px-3 pb-2 animate-in fade-in slide-in-from-bottom-2 duration-150">
            <span data-stage-reaction-strip className="mx-auto flex max-w-2xl items-center gap-2 overflow-x-auto rounded-xl border border-white/10 bg-black/90 p-2 backdrop-blur-[24px] [scrollbar-width:none]">
              {STAGE_REACTIONS.map(r => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => sendReaction(r.emoji)}
                  className="flex h-11 w-11 shrink-0 grow items-center justify-center rounded-[10px] border border-white/[0.12] bg-white/[0.07] text-xl transition-transform active:scale-90 [@media(hover:hover)]:hover:bg-white/20"
                >
                  {r.emoji}
                </button>
              ))}
            </span>
          </span>
        )}
        <Button
          onClick={sendHeart}
          {...tray.buttonProps}
          size="lg"
          aria-label={_copy("copy.8a7ede6b5f07", { defaultValue: "Reactions" })}
          title={_copy("copy.12b91b0ac5dd", { defaultValue: "{{value1}}: hold to react", value1: _copy("copy.8a7ede6b5f07", { defaultValue: "Reactions" }) })}
          className="rounded-[10px] w-11 h-11 p-0 shrink-0 touch-manipulation select-none bg-white/10 backdrop-blur-md border border-white/10 hover:bg-white/20 text-white [-webkit-touch-callout:none]"
        >
          <span ref={heart} className="flex"><Heart className="w-5 h-5" /></span>
        </Button>
      </span>
    </>
  );
}
