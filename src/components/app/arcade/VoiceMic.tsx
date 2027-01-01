import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import Mic from '@/components/ui/cut-icons/mic';
import MicOff from '@/components/ui/cut-icons/mic-off';
import { gameVoice } from '@/lib/game-voice/game-voice';

/** One button for talking to whoever is near you, drawn like the buttons beside it. */
export function VoiceMic({ className, dedicated = false }: { className: string; dedicated?: boolean }) {
  const { t } = useTranslation();
  const { phase, live, speaking, needsTap, micBlocked } = useSyncExternalStore(gameVoice.subscribe, gameVoice.getState, gameVoice.getState);
  // Signed out, the room itself already asks people to sign in.
  if (phase === 'off' || phase === 'guest') return null;
  const ready = phase === 'on';
  const listenOnly = needsTap && !dedicated;
  const label = phase === 'connecting' ? t('arcade.voice.joining', 'Joining voice…')
    : phase === 'soon' ? t('arcade.voice.soon', 'Voice chat switches on soon')
      : phase === 'failed' ? t('arcade.voice.failed', 'Voice could not connect. Tap the mic to try again.')
        : listenOnly ? t('arcade.voice.tapToHear', 'Tap to hear voices')
          : micBlocked && !live ? t('arcade.voice.micBlocked', 'Allow the microphone for this site to talk')
            : dedicated ? (live ? t('square.mute', 'Mute') : t('square.unmute', 'Unmute'))
              : live ? t('arcade.voice.micOn', 'Mic on') : t('arcade.voice.micOff', 'Mic off');
  const press = () => {
    if (!ready) { if (phase === 'failed') gameVoice.reconnect(); return; }
    // A listen-only control must never publish audio. The Square has a
    // separate speaker control, so its mic always acts on the microphone.
    if (listenOnly) { gameVoice.resume(); return; }
    void gameVoice.toggleMic();
    if (needsTap && !live) gameVoice.resume();
  };
  return <button type="button" className={className} data-voice-mic="" data-live={live || undefined} data-talking={speaking || undefined}
    data-off={!live || undefined} aria-pressed={live} aria-label={label} title={label} onClick={press}>
    {live ? <Mic aria-hidden="true" /> : <MicOff aria-hidden="true" />}
  </button>;
}
