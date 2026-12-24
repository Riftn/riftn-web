import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { activeAlarm, alarmLabel, type ListenerAlarm } from './listener-alarm';
import { roomLabels } from './community-extras';


const Timer = createContext<{ at: number; choose: (minutes: number) => void } | null>(null);

// The room provider outlives the expanded panel. Leaving or becoming a speaker
// discards the alarm so a previous session can never end a new one.
export function ListenerTimerProvider({ room, role, leave, children }: {
  room?: string; role?: string | null; leave: () => Promise<void>; children: ReactNode;
}) {
  const [alarm, setAlarm] = useState<ListenerAlarm | null>(null);
  const current = activeAlarm(alarm, room, role);
  const latest = useRef({ current, leave });
  latest.current = { current, leave };
  useEffect(() => {
    if (!current) {
      if (alarm) setAlarm(null);
      return;
    }
    let finished = false;
    let timer: ReturnType<typeof setTimeout>;
    const check = () => {
      if (finished || latest.current.current !== current) return;
      clearTimeout(timer);
      const left = current.at - Date.now();
      if (left > 0) { timer = setTimeout(check, left); return; }
      finished = true;
      setAlarm(null);
      void latest.current.leave().catch(() => undefined);
    };
    check();
    document.addEventListener('visibilitychange', check);
    return () => {
      finished = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [alarm, current]);
  const choose = (minutes: number) => {
    setAlarm(room && role === 'listener' && minutes > 0 ? { room, at: Date.now() + minutes * 60000 } : null);
  };
  return <Timer.Provider value={{ at: current?.at ?? 0, choose }}>{children}</Timer.Provider>;
}

export function ListenerTimer() {
  const timer = useContext(Timer);
  const { i18n } = useTranslation();
  if (!timer) return null;
  const labels = roomLabels(i18n.language);
  const label = timer.at ? '⏲ ' + alarmLabel(timer.at) : labels.leave;
  const choices = timer.at ? [0] : [15, 30, 60];
  return (
    <div className="my-2 flex flex-wrap items-center gap-2 text-sm text-zinc-200">
      <span>{label}</span>
      {choices.map(n => <button key={n} type="button" className="rounded-full bg-white/10 px-3 py-2 hover:bg-white/20"
        onClick={() => timer.choose(n)}>{n ? n + '′' : labels.cancel}</button>)}
    </div>
  );
}
