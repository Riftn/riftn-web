import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Clock from '@/components/ui/cut-icons/clock';
import { missionDeadline, splitTimeLeft, type MissionKey } from './growthReport';
import './mission-motion.css';

/** One character of the clock. A changed one rolls up and out as the next rolls in. */
function Digit({ char }: { char: string }) {
  const shown = useRef({ char, before: null as string | null });
  if (shown.current.char !== char) shown.current = { char, before: shown.current.char };
  const { before } = shown.current;
  return (
    <span data-mission-digit>
      {before != null && <span key={'out' + before + char} data-digit-out>{before}</span>}
      <span key={'in' + char} data-digit-in={before != null ? '' : undefined}>{char}</span>
    </span>
  );
}

/** Ticks on the second, so every countdown on the page changes together. */
function useSecond() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let timer = 0;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      timer = window.setTimeout(tick, 1000 - time % 1000);
    };
    timer = window.setTimeout(tick, 1000 - Date.now() % 1000);
    return () => window.clearTimeout(timer);
  }, []);
  return now;
}

/** How long is left in the goal's day, month or year. */
export function MissionCountdown({ mission }: { mission: MissionKey }) {
  const { t, i18n } = useTranslation();
  const now = useSecond();
  const { clock, ends } = missionDeadline(mission, now);
  const { days, hours, minutes, seconds } = splitTimeLeft(ends, now);
  const two = (n: number) => String(n).padStart(2, '0');
  const unit = (name: 'days' | 'hours' | 'minutes' | 'seconds') => t(`statsGrowth.timeLeft.${name}`);
  const coarse = [days ? `${days}${unit('days')}` : '', `${two(hours)}${unit('hours')}`, `${two(minutes)}${unit('minutes')}`].filter(Boolean);
  let month: string;
  try {
    month = new Date(now).toLocaleDateString(i18n.language || 'en', { month: 'long', timeZone: 'UTC' });
  } catch {
    month = new Date(now).toLocaleDateString('en', { month: 'long', timeZone: 'UTC' });
  }
  const phrase = (time: string) => t(`statsGrowth.timeLeft.${clock}`, { time, month, year: new Date(now).getUTCFullYear() });
  // Each language puts the time where it belongs, so the sentence is split around it.
  const [lead = '', tail = ''] = phrase('\u0000').split('\u0000');
  const time = [...coarse, `${two(seconds)}${unit('seconds')}`].join(' ');
  return (
    <p data-mission-countdown className="mt-2 flex items-center gap-1.5 text-xs leading-4 text-zinc-300 tabular-nums">
      <Clock aria-hidden className="h-3.5 w-3.5 shrink-0" />
      <span className="sr-only">{phrase(coarse.join(' '))}</span>
      <span aria-hidden>
        {lead}
        {/* A row, so the figures read left to right in Arabic too. */}
        <bdi dir="ltr" className="inline-flex whitespace-pre align-top font-semibold text-white">
          {/* Keyed from the right, so the seconds keep their place when the days drop off. */}
          {[...time].map((char, index) => /\d/.test(char)
            ? <Digit key={time.length - index} char={char} />
            : <span key={time.length - index}>{char}</span>)}
        </bdi>
        {tail}
      </span>
    </p>
  );
}
