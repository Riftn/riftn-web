import { useCallback, useEffect, useRef, useState } from 'react';
import { safeVoices } from '@/hooks/dub-preference';
import { away } from './away';

export function useDeskSpeech(desk: number, language: string) {
  const current = useRef<SpeechSynthesisUtterance | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const stop = useCallback(() => {
    if (!current.current) return;
    current.current = null;
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }, []);
  useEffect(() => {
    safeVoices();
    const hide = () => { if (away()) stop(); };
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      stop();
    };
  }, [desk, stop]);
  const speak = (text: string) => {
    stop();
    const engine = window.speechSynthesis;
    if (!engine || engine.speaking || !window.SpeechSynthesisUtterance) {
      setUnavailable(true);
      return;
    }
    const voices = safeVoices().filter(v => v.localService &&
      v.lang.toLowerCase().split(/[-_]/)[0] === language.toLowerCase().split(/[-_]/)[0]);
    if (!voices.length) { setUnavailable(true); return; }
    const line = new SpeechSynthesisUtterance(text.slice(0,420));
    line.voice = voices[desk % voices.length];
    line.lang = line.voice.lang;
    line.rate = [1,1.04,.96,1.02,.93][desk] ?? 1;
    const finish = (event: Event) => {
      if (current.current !== line) return;
      current.current = null;
      setSpeaking(false);
      setUnavailable(event.type === 'error');
    };
    line.onend = finish;
    line.onerror = finish;
    setUnavailable(false);
    current.current = line;
    setSpeaking(true);
    engine.speak(line);
  };
  return { speak, stop, speaking, unavailable };
}
