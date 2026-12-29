import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import Mic from '@/components/ui/cut-icons/mic';
import MicOff from '@/components/ui/cut-icons/mic-off';
import { gameVoice } from '@/lib/game-voice/game-voice';

/** One button for talking to whoever is near you, drawn like the buttons beside it. */
export function VoiceMic({ className }: { className: string }) {
  const { t } = useTranslation();
  const { phase, live, speaking, needsTap, micBlocked } = useSyncExternalStore(gameVoice.subscribe, gameVoice.getState, gameVoice.getState);
  // Signed out, the room itself already asks people to sign in.
  if (phase === 'off' || phase === 'guest') return null;
  const ready = phase === 'on';
  const label = phase === 'connecting' ? t('arcade.voice.joining', 'Joining voice…')
    : phase === 'soon' ? t('arcade.voice.soon', 'Voice chat switches on soon')
      : phase === 'failed' ? t('arcade.voice.failed', 'Voice could not connect. Tap the mic to try again.')
        : needsTap ? t('arcade.voice.tapToHear', 'Tap to hear voices')
          : micBlocked && !live ? t('arcade.voice.micBlocked', 'Allow the microphone for this site to talk')
            : live ? t('arcade.voice.micOn', 'Mic on') : t('arcade.voice.micOff', 'Mic off');
  const press = () => {
    if (!ready) { if (phase === 'failed') gameVoice.reconnect(); return; }
    // The browser held the sound back: this tap only lets it play, the mic stays as it was.
    if (needsTap) { gameVoice.resume(); return; }
    void gameVoice.toggleMic();
  };
  return <button type="button" className={className} data-voice-mic="" data-live={live || undefined} data-talking={speaking || undefined}
    data-off={!live || undefined} aria-pressed={live} aria-label={label} title={label} onClick={press}>
    {live ? <Mic aria-hidden="true" /> : <MicOff aria-hidden="true" />}
  </button>;
}
