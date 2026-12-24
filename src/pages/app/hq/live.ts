import { useQuery } from '@tanstack/react-query';
import { DEHUB_API_BASE } from '@/lib/api/dehub/core';
import type { Code } from './code';
import { inApp } from './away';

export const apps = ['web', 'mobile', 'tv', 'xbox'] as const;
export type App = typeof apps[number];
export type Work = {
  id: string;
  app: App;
  title: string | null;
  stage: 'building' | 'review' | 'merged' | 'released';
  checks?: 'running' | 'passed' | 'failed';
  startedAt: string;
  at: string;
};
/** The newest site version, and the newest update that has reached both iPhone and Android. */
export type Release = { id: string; at?: string };
export type Channel = 'site' | 'phones';
export type Live = { asOf: string; releases?: Partial<Record<Channel, Release>>; apps: Record<App, { open: number; done: number }>; items: Work[] };
export type Step = 'building' | 'review' | 'testing' | 'passed' | 'fixing' | 'merged' | 'live';

/** The apps each desk looks after; Echo and Atlas see everything. */
export const beats: readonly (readonly App[])[] = [apps, ['web'], ['mobile'], ['tv', 'xbox'], apps];
export const tint: Record<Step, string> = {
  building: '#ffd27a', review: '#c3a6ff', testing: '#7ac8ff', passed: '#8df0c0', fixing: '#ff9d8a', merged: '#8fb4ff', live: '#5dffa8',
};

export const isOpen = (work: Work) => work.stage === 'building' || work.stage === 'review';

export function step(work: Work): Step {
  if (work.stage === 'released') return 'live';
  if (work.stage === 'merged') return 'merged';
  if (work.checks) return ({ running: 'testing', passed: 'passed', failed: 'fixing' } as const)[work.checks];
  return work.stage;
}

export const covering = (items: Work[], chosen: readonly App[]) => items.filter(work => chosen.includes(work.app));

export const newest = (items: Work[]) =>
  items.reduce<Work | undefined>((best, work) => !best || Date.parse(work.at) > Date.parse(best.at) ? work : best, undefined);

/** What went live since the last look. On the first look, only something from the last ten minutes counts. */
export function landed(live: Live, seen: Set<string>, first: boolean): Channel[] {
  return (['site', 'phones'] as const).filter(channel => {
    const release = live.releases?.[channel];
    if (!release || seen.has(channel + release.id)) return false;
    seen.add(channel + release.id);
    return first ? !!release.at && Date.parse(live.asOf) - Date.parse(release.at) < 10 * 60000 : [...seen].filter(id => id.startsWith(channel)).length > 1;
  });
}

/** Measured against the feed's own clock, so a phone set wrong still reads right. */
export function ago(at: string, now: string, language: string) {
  const minutes = Math.max(0, Math.floor((Date.parse(now) - Date.parse(at)) / 60000));
  const [amount, unit] = minutes < 60 ? [minutes, 'minute'] as const : minutes < 1440 ? [Math.floor(minutes / 60), 'hour'] as const : [Math.floor(minutes / 1440), 'day'] as const;
  return new Intl.RelativeTimeFormat(language, { numeric: 'auto', style: 'narrow' }).format(-amount, unit);
}

export function useLiveWork() {
  return useQuery({
    queryKey: ['hq', 'live'],
    // The team keeps talking on another tab, so what they know has to stay true there too, just less often.
    refetchInterval: () => document.hidden ? 20000 : 5000,
    refetchIntervalInBackground: !inApp(),
    staleTime: 0,
    retry: false,
    queryFn: async ({ signal }): Promise<Live> => {
      const response = await fetch(DEHUB_API_BASE + '/api/hq/live', { signal, credentials: 'omit' });
      if (!response.ok) throw new Error('Live work unavailable');
      const live: Live = await response.json();
      if (!Array.isArray(live?.items)) throw new Error('Live work unavailable');
      return live;
    },
  });
}

/** The newest public lines of code. HQ has some of its own until these arrive. */
export function useCode() {
  return useQuery({
    queryKey: ['hq', 'code'],
    refetchInterval: 90000,
    staleTime: 60000,
    retry: false,
    queryFn: async ({ signal }): Promise<Code> => {
      const response = await fetch(DEHUB_API_BASE + '/api/hq/code', { signal, credentials: 'omit' });
      if (!response.ok) throw new Error('Code unavailable');
      return response.json();
    },
  });
}
