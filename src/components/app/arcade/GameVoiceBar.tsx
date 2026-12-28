/**
 * The voice control over an online arcade game: a mic you tap to leave open
 * or hold to talk, and who is in voice (who is talking, how well you can hear
 * them, mute one). The talking is in lib/game-voice; this only draws it.
 *
 * Sits over the game, so it is drawn dark in every theme (data-on-media).
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Users, Volume2, VolumeX } from 'lucide-react';
import Mic from '@/components/ui/cut-icons/mic';
import MicOff from '@/components/ui/cut-icons/mic-off';
import { cn } from '@/lib/utils';
import { formatCount } from '@/lib/format-count';
import { gameVoice, type VoicePerson } from '@/lib/game-voice/game-voice';
import { StatusNote } from '@/components/app/StatusNote';

/** A press longer than this is push-to-talk; shorter is a tap that toggles the mic. */
const HOLD_MS = 280;

function useGameVoiceState() {
  return useSyncExternalStore(gameVoice.subscribe, gameVoice.getState, gameVoice.getState);
}

function Meter({ gain }: { gain: number }) {
  // Three bars: how well you can hear them from where you stand.
  const bars = gain <= 0.02 ? 0 : gain < 0.35 ? 1 : gain < 0.75 ? 2 : 3;
  return (
    <span aria-hidden="true" className="flex h-3 items-end gap-[2px]">
      {[1, 2, 3].map((n) => (
        <span
          key={n}
          className={cn('w-[3px] rounded-[1px]', n <= bars ? 'bg-white' : 'bg-white/20')}
          style={{ height: `${4 + n * 3}px` }}
        />
      ))}
    </span>
  );
}

function PersonRow({ p }: { p: VoicePerson }) {
  const { t } = useTranslation();
  const far = p.gain <= 0.02;
  const status = !p.here
    ? t('arcade.voice.notInVoice', { defaultValue: 'Not in voice' })
    : p.muted
      ? t('arcade.voice.mutedByYou', { defaultValue: 'Muted' })
      : p.speaking
        ? t('arcade.voice.talking', { defaultValue: 'Talking' })
        : far
          ? t('arcade.voice.tooFar', { defaultValue: 'Too far to hear' })
          : '';
  return (
    <li className="flex h-11 items-center gap-2.5" data-game-voice-person={p.uid}>
      <span
        className={cn(
          'flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-[12px] font-semibold uppercase text-white',
          p.speaking && !p.muted && 'ring-2 ring-emerald-400',
        )}
      >
        {(p.name || '?').replace(/^@/, '').slice(0, 1)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-semibold leading-tight text-white">{p.name}</span>
        {status ? <span className="block truncate text-[11px] leading-tight text-white/60">{status}</span> : null}
      </span>
      {p.here && !p.muted ? <Meter gain={p.gain} /> : null}
      <button
        type="button"
        onClick={() => gameVoice.toggleMute(p.uid)}
        aria-pressed={p.muted}
        aria-label={
          p.muted
            ? t('arcade.voice.unmutePlayer', { defaultValue: 'Unmute {{name}}', name: p.name })
            : t('arcade.voice.mutePlayer', { defaultValue: 'Mute {{name}}', name: p.name })
        }
        className={cn(
          'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-transform active:scale-[0.97]',
          p.muted ? 'bg-red-500/20 text-red-300' : 'bg-white/[0.06] text-white [@media(hover:hover)]:hover:bg-white/[0.12]',
        )}
      >
        {p.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
      </button>
    </li>
  );
}

export function GameVoiceBar({ className, onSignIn }: { className?: string; onSignIn?: () => void }) {
  const { t } = useTranslation();
  const v = useGameVoiceState();
  const [open, setOpen] = useState(false);
  const press = useRef<{ timer: number | null; held: boolean }>({ timer: null, held: false });
  const root = useRef<HTMLDivElement>(null);

  // Tap outside closes the list. The game frame takes taps without telling
  // this page, so leaving the page's focus counts as outside too.
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (root.current && e.target instanceof Node && root.current.contains(e.target)) return;
      setOpen(false);
    };
    const blur = () => setOpen(false);
    document.addEventListener('pointerdown', close);
    window.addEventListener('blur', blur);
    return () => {
      document.removeEventListener('pointerdown', close);
      window.removeEventListener('blur', blur);
    };
  }, [open]);

  if (v.phase === 'off') return null;

  const ready = v.phase === 'on';
  const inVoice = v.people.filter((p) => p.here).length + (ready ? 1 : 0);
  const anyoneTalking = v.people.some((p) => p.speaking && !p.muted);

  const onDown = (e: React.PointerEvent) => {
    if (!ready) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    press.current.held = false;
    press.current.timer = window.setTimeout(() => {
      press.current.timer = null;
      press.current.held = true;
      void gameVoice.holdStart();
    }, HOLD_MS);
  };
  const onUp = () => {
    if (press.current.timer) {
      window.clearTimeout(press.current.timer);
      press.current.timer = null;
      if (ready) void gameVoice.toggleMic();
      return;
    }
    if (press.current.held) {
      press.current.held = false;
      void gameVoice.holdEnd();
    }
  };
  const onCancel = () => {
    if (press.current.timer) window.clearTimeout(press.current.timer);
    press.current.timer = null;
    if (press.current.held) {
      press.current.held = false;
      void gameVoice.holdEnd();
    }
  };
  const onMicClick = () => {
    if (v.phase === 'guest') onSignIn?.();
    else if (v.phase === 'failed') gameVoice.reconnect();
    else if (v.phase === 'soon') setOpen(true);
  };

  const modeLine =
    v.mode === 'near'
      ? t('arcade.voice.nearby', { defaultValue: 'Players near you can hear you' })
      : t('arcade.voice.everyone', { defaultValue: 'Everyone in the room can hear you' });
  const note =
    v.phase === 'guest'
      ? t('arcade.voice.signIn', { defaultValue: 'Sign in to use voice' })
      : v.phase === 'soon'
        ? t('arcade.voice.soon', { defaultValue: 'Voice chat switches on soon' })
        : v.phase === 'failed'
          ? t('arcade.voice.failed', { defaultValue: 'Voice could not connect. Tap the mic to try again.' })
          : v.phase === 'connecting'
            ? t('arcade.voice.joining', { defaultValue: 'Joining voice…' })
            : v.micBlocked
              ? t('arcade.voice.micBlocked', { defaultValue: 'Allow the microphone for this site to talk' })
              : '';

  const micLabel = v.live
    ? t('arcade.voice.micOn', { defaultValue: 'Mic on' })
    : t('arcade.voice.micOff', { defaultValue: 'Mic off' });

  return (
    <div ref={root} data-on-media data-game-voice className={cn('absolute z-30 flex flex-col items-end gap-2', className)}>
      <div className="flex items-center gap-2">
        {v.needsTap ? (
          <button
            type="button"
            onClick={() => gameVoice.resume()}
            className="flex h-10 items-center rounded-[10px] bg-white px-3 text-[13px] font-semibold text-zinc-950 transition-transform active:scale-[0.97]"
          >
            {t('arcade.voice.tapToHear', { defaultValue: 'Tap to hear voices' })}
          </button>
        ) : null}
        <div className="flex h-10 items-center gap-1 rounded-[10px] bg-black/70 p-1 ring-1 ring-white/15 backdrop-blur-xl">
          <button
            type="button"
            data-game-voice-mic
            aria-label={ready ? micLabel : note || micLabel}
            aria-pressed={v.live}
            onPointerDown={onDown}
            onPointerUp={onUp}
            onPointerCancel={onCancel}
            // A keyboard press has no pointer events; it toggles like a tap.
            onClick={(e) => (ready ? e.detail === 0 && void gameVoice.toggleMic() : onMicClick())}
            onContextMenu={(e) => e.preventDefault()}
            className={cn(
              'flex h-8 w-8 touch-none select-none items-center justify-center rounded-lg transition-[transform,box-shadow] active:scale-[0.97]',
              v.live ? 'bg-white text-zinc-950' : 'text-white [@media(hover:hover)]:hover:bg-white/[0.1]',
              v.live && v.speaking && 'shadow-[0_0_0_2px_rgb(52,211,153)]',
              !ready && v.phase !== 'connecting' && 'opacity-60',
            )}
          >
            {v.phase === 'connecting' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : v.live ? (
              <Mic className="h-[18px] w-[18px]" />
            ) : (
              <MicOff className="h-[18px] w-[18px]" />
            )}
          </button>
          <button
            type="button"
            data-game-voice-people
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-label={t('arcade.voice.people', { defaultValue: 'Voice chat' })}
            className="relative flex h-8 items-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold tabular-nums text-white transition-transform active:scale-[0.97] [@media(hover:hover)]:hover:bg-white/[0.1]"
          >
            <Users className="h-4 w-4 shrink-0" />
            {ready ? formatCount(inVoice) : null}
            {anyoneTalking ? (
              <span aria-hidden="true" className="absolute right-1 top-1 h-2 w-2 rounded-full bg-emerald-400" />
            ) : null}
          </button>
        </div>
      </div>

      {open ? (
        <div
          role="dialog"
          aria-label={t('arcade.voice.people', { defaultValue: 'Voice chat' })}
          className="w-[272px] max-w-[calc(100vw-24px)] rounded-2xl bg-black/80 p-3 ring-1 ring-white/15 backdrop-blur-xl animate-in fade-in-0 slide-in-from-top-1 duration-200"
        >
          <p className="text-[14px] font-semibold text-white">{t('arcade.voice.people', { defaultValue: 'Voice chat' })}</p>
          <p className="mt-0.5 text-[12px] leading-snug text-white/70">{ready ? modeLine : note}</p>
          {ready && note ? <StatusNote className="mt-1">{note}</StatusNote> : null}
          {ready ? (
            v.people.length ? (
              <ul className="mt-2 max-h-[44vh] overflow-y-auto">
                {v.people.map((p) => (
                  <PersonRow key={p.uid} p={p} />
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-[12px] text-white/60">{t('arcade.voice.empty', { defaultValue: 'Nobody else is here yet' })}</p>
            )
          ) : null}
          {v.phase === 'guest' && onSignIn ? (
            <button
              type="button"
              onClick={onSignIn}
              className="mt-3 h-10 w-full rounded-[10px] bg-white text-[13px] font-semibold text-zinc-950 transition-transform active:scale-[0.97]"
            >
              {t('arcade.voice.signInButton', { defaultValue: 'Sign in' })}
            </button>
          ) : null}
          {ready ? (
            <p className="mt-2 border-t border-white/10 pt-2 text-[11px] leading-snug text-white/60">
              {t('arcade.voice.hint', { defaultValue: 'Tap the mic to leave it on. Hold it to talk only while pressed.' })}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
