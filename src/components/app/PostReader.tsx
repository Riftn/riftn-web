import { useEffect, useRef, useState } from 'react';
import { Headphones, Pause, Play, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { readingChunks, usePostReading } from '@/lib/post-listen';
import { resolveLanguage } from '@/lib/user-language-store';
import { speechSentences, speechText } from '@/lib/speech-text';
import { suspendPageMediaSessions } from '@/lib/media-session';

export function PostReader() {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const { reading, setReading } = usePostReading(walletAddress);
  const [state, setState] = useState<'loading' | 'playing' | 'paused'>('loading');
  const toggle = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!reading) return;
    const engine = window.speechSynthesis;
    const language = resolveLanguage();
    let disposed = false;
    let current: SpeechSynthesisUtterance | null = null;
    let lines: string[] = [];
    let index = 0;
    let release: (() => void) | undefined;
    setState('loading');

    const close = () => setReading(previous => previous === reading ? null : previous);
    const fail = () => {
      if (disposed) return;
      toast.error(t('postOptions.listenError', 'Could not read this post aloud.'));
      close();
    };
    const pause = () => {
      if (current) {
        current = null;
        engine.cancel();
      }
      release?.();
      release = undefined;
      setState('paused');
    };
    const speak = () => {
      if (disposed) return;
      if (index === lines.length) { close(); return; }
      release ??= suspendPageMediaSessions();
      const line = new SpeechSynthesisUtterance(lines[index]);
      line.lang = language;
      current = line;
      line.onend = () => {
        if (current !== line) return;
        current = null;
        index++;
        speak();
      };
      line.onerror = event => {
        if (current !== line) return;
        current = null;
        if (event.error === 'not-allowed') pause();
        else if (event.error === 'interrupted' || event.error === 'canceled') close();
        else fail();
      };
      setState('playing');
      engine.speak(line);
    };

    const prepare = async () => {
      const { translateForReading } = await import('./TranslatableText');
      const clean = speechText(reading.text.replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')).replace(/https?:\/\/\S+/g, ' ');
      for (const chunk of readingChunks(clean)) {
        if (disposed) return;
        lines.push(...speechSentences(await translateForReading(chunk, language)));
      }
      if (disposed) return;
      if (!lines.length) { fail(); return; }
      toggle.current = () => current ? pause() : speak();
      if (document.hidden) pause();
      else speak();
    };

    const onVisibility = () => { if (document.hidden && current) pause(); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', close);
    void prepare().catch(fail);
    return () => {
      disposed = true;
      toggle.current = null;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', close);
      if (current) {
        current = null;
        engine.cancel();
      }
      release?.();
    };
  }, [reading, setReading, t]);

  if (!reading) return null;
  const playing = state === 'playing';
  return (
    <div className="fixed z-[100] bottom-[calc(5rem+env(safe-area-inset-bottom))] lg:bottom-6 left-1/2 -translate-x-1/2 w-[min(23rem,92vw)] rounded-2xl border border-border bg-background text-foreground flex items-center gap-2 px-2 py-1">
      <button
        type="button" disabled={state === 'loading'}
        className="grid place-items-center h-11 w-11 shrink-0 hover:scale-105"
        aria-label={playing ? t('audioPost.pause', 'Pause') : t('audioPost.play', 'Play')}
        onClick={() => toggle.current?.()}
      >
        {state === 'loading' ? <Headphones className="animate-pulse" size={20} /> : playing ? <Pause size={20} /> : <Play size={20} />}
      </button>
      <span className="truncate flex-1 text-sm" aria-live="polite">
        {state === 'loading' ? t('common.translating', 'Translating…') : reading.text.slice(0, 100)}
      </span>
      <button type="button" aria-label={t('common.close', 'Close')} className="grid place-items-center h-11 w-11 shrink-0 hover:scale-105" onClick={() => setReading(null)}>
        <X size={20} />
      </button>
    </div>
  );
}
