import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import Mic from '@/components/ui/cut-icons/mic';
import X from '@/components/ui/cut-icons/close';
import { useVoiceSampleRecorder } from '@/hooks/use-voice-sample-recorder';
import { invokeAi, readFunctionError } from '@/lib/ai-invoke';
import { tidyDictationLocally } from '@/lib/dictation-tidy';
import { cn } from '@/lib/utils';

/** A press shorter than this is a tap: it keeps recording until the next tap. */
const TAP_MS = 350;
const MAX_SECONDS = 120;
// Inline so canvas themes that repaint colour classes can't wash out the live state.
const RED = 'hsl(0 84% 60%)';
const RED_WASH = 'hsl(0 84% 60% / 0.16)';
const RED_TEXT = 'hsl(0 80% 56%)';

type Props = {
  /** Gets what was said, ready to send as the next message. */
  onText: (text: string) => void;
  disabled?: boolean;
  /** Same footprint as the composer's other round buttons. */
  buttonClassName: string;
};

/**
 * Voice notes for the Assistant: tap the mic, talk, tap again to send (or
 * hold and let go). The take is written up and sent as your message, so the
 * Assistant answers it like anything typed.
 */
export function AssistantVoiceNoteButton({ onText, disabled, buttonClassName }: Props) {
  const { t } = useTranslation();
  const [working, setWorking] = useState(false);
  const [locked, setLocked] = useState(false);
  const mounted = useRef(false);
  const pressedAt = useRef(0);
  const holding = useRef(false);
  const live = useRef(false);
  const latest = useRef(onText);
  latest.current = onText;
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const recorder = useVoiceSampleRecorder(true, async (file, seconds) => {
    live.current = false;
    setLocked(false);
    if (seconds < 1 && file.size < 2000) return;
    setWorking(true);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('diarize', 'false');
      form.append('tagAudioEvents', 'false');
      const { data, error } = await invokeAi<{ text?: string }>('elevenlabs-transcribe', { body: form });
      if (error) throw new Error(await readFunctionError(error, data));
      const spoken = tidyDictationLocally(data?.text ?? '');
      if (!spoken) throw new Error(t('assistant.voiceNoteNoSpeech', "Didn't catch that. Try again or type it."));
      if (mounted.current) latest.current(spoken);
    } catch (error) {
      if (mounted.current) toast.error(error instanceof Error ? error.message : t('assistant.voiceNoteNoSpeech', "Didn't catch that. Try again or type it."));
    } finally {
      if (mounted.current) setWorking(false);
    }
  }, () => {
    live.current = false;
    setLocked(false);
    toast.error(t('editor.voiceClone.noMic', 'Could not use the microphone.'));
  }, MAX_SECONDS, () => { live.current = true; });

  const recording = recorder.recording || locked;

  const onPointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || disabled || working) return;
    event.preventDefault();
    if (recording) { recorder.stopRecording(); return; }
    void recorder.startRecording();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    pressedAt.current = Date.now();
    holding.current = true;
  };
  const onPointerUp = () => {
    if (!holding.current) return;
    holding.current = false;
    // Short press, or the mic is still being allowed: keep going until a tap.
    if (Date.now() - pressedAt.current < TAP_MS || !live.current) { setLocked(true); return; }
    recorder.stopRecording();
  };
  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    if (event.repeat || disabled || working) return;
    if (recording) { recorder.stopRecording(); return; }
    void recorder.startRecording();
    setLocked(true);
  };
  const cancel = () => {
    live.current = false;
    holding.current = false;
    setLocked(false);
    recorder.cancelRecording();
  };

  const time = `${Math.floor(recorder.seconds / 60)}:${String(recorder.seconds % 60).padStart(2, '0')}`;
  const label = working
    ? t('assistant.voiceNoteWorking', 'Writing up your voice note…')
    : recording
      ? t('assistant.voiceNoteSend', 'Send voice note')
      : t('assistant.voiceNoteStart', 'Record a voice note');

  return (
    <div data-voice-note className="flex shrink-0 items-center gap-1">
      {recording && (
        <>
          <button type="button" onClick={cancel} className={buttonClassName}
            aria-label={t('assistant.voiceNoteCancel', 'Cancel voice note')}
            title={t('assistant.voiceNoteCancel', 'Cancel voice note')}>
            <X className="w-[16px] h-[16px]" />
          </button>
          <span className="flex items-center gap-1.5 pr-1 text-[13px] font-semibold tabular-nums text-white/80" aria-live="polite">
            <span className="inline-flex size-2.5 rounded-full motion-safe:animate-pulse" style={{ backgroundColor: RED }} aria-hidden />
            {time}
          </span>
        </>
      )}
      {working && (
        <span className="pr-1 text-[13px] text-white/60" aria-live="polite">{label}</span>
      )}
      <button type="button" data-voice-note-button data-recording={recording || undefined}
        aria-label={label} title={label} aria-pressed={recording}
        disabled={(disabled && !recording) || working}
        onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown} onContextMenu={event => event.preventDefault()}
        style={recording ? { backgroundColor: RED_WASH, color: RED_TEXT } : undefined}
        className={cn(buttonClassName, 'select-none [touch-action:none] [-webkit-touch-callout:none]')}>
        {working
          ? <Loader2 className="w-[18px] h-[18px] animate-spin" />
          : recording
            ? <span className="block size-3 rounded-[3px]" style={{ backgroundColor: RED }} aria-hidden />
            : <Mic className="w-[18px] h-[18px]" />}
      </button>
    </div>
  );
}
