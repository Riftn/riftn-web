import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useTranslation as useTextTranslation } from '@/components/app/TranslatableText';
import { autoTranslateEnabled, setAutoTranslateEnabled, subscribeAutoTranslate } from '@/lib/auto-translate-setting';
import type { Line } from './wire';

/** What the app says about translating. It asks people once before any of their words leave for a translator. */
type Permit = { allowed: boolean; on: boolean };
const CHANGED = 'riftn-translate';
const permit = () => (window as Window & { riftnTranslate?: Permit }).riftnTranslate;

export type Translating = {
  /** An app that can't ask yet shows nothing of this. */
  offered: boolean;
  /** Lines in another language turn into yours by themselves. */
  auto: boolean;
  /** Nobody has said yes yet, so a tap asks first. */
  asks: boolean;
  turn: (on: boolean) => void;
};

/** The same switch as Auto-translate in the settings. Inside the app, the app keeps it. */
export function useTranslating(bridge?: { postMessage: (message: string) => void }): Translating {
  const on = useSyncExternalStore(subscribeAutoTranslate, autoTranslateEnabled);
  const [told, setTold] = useState(permit);
  useEffect(() => {
    if (!bridge) return;
    const hear = () => { const now = permit(); setTold(now && { ...now }); if (now) setAutoTranslateEnabled(now.on); };
    hear(); addEventListener(CHANGED, hear);
    return () => removeEventListener(CHANGED, hear);
  }, [bridge]);
  const offered = !bridge || !!told, asks = !!bridge && !told?.allowed;
  const turn = useCallback((next: boolean) => {
    if (!asks) setAutoTranslateEnabled(next);
    bridge?.postMessage(`square:translate:${next ? 'on' : 'off'}`);
  }, [asks, bridge]);
  return useMemo(() => ({ offered, asks, auto: offered && !asks && on, turn }), [offered, asks, on, turn]);
}

/** One line of chat in the reader's own language. Your own lines stay as you wrote them, until you ask. */
export function useLineWords(line: Line, mine: boolean, auto: boolean, near?: React.RefObject<Element>) {
  return useTextTranslation(line.text, 'chat', near, false, mine ? null : line.face?.address ?? line.name, undefined, '', mine || !auto);
}

const CROWD = 12;
/** The newest line of each person who spoke lately: the ones that can be over somebody's head. */
export function overHeads(lines: Line[], mine: (line: Line) => boolean): Line[] {
  const found = new Map<number, Line>();
  for (let i = lines.length - 1; i >= 0 && found.size < CROWD; i--) {
    const line = lines[i];
    if (line.at === undefined && !found.has(line.n) && !mine(line)) found.set(line.n, line);
  }
  return [...found.values()];
}

/** Keeps the words over one head in the reader's language, also while the chat is shut. */
export function HeadWords({ line, auto, put }: { line: Line; auto: boolean; put: (line: Line, text: string) => void }) {
  const { isTranslated, translatedText } = useLineWords(line, false, auto);
  const text = isTranslated && translatedText ? translatedText : line.text;
  useEffect(() => put(line, text), [put, line, text]);
  return null;
}
