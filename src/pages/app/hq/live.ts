import { useQuery } from '@tanstack/react-query';
import { DEHUB_API_BASE } from '@/lib/api/dehub/core';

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
export type Live = { asOf: string; apps: Record<App, { open: number; done: number }>; items: Work[] };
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

/** Measured against the feed's own clock, so a phone set wrong still reads right. */
export function ago(at: string, now: string, language: string) {
  const minutes = Math.max(0, Math.floor((Date.parse(now) - Date.parse(at)) / 60000));
  const [amount, unit] = minutes < 60 ? [minutes, 'minute'] as const : minutes < 1440 ? [Math.floor(minutes / 60), 'hour'] as const : [Math.floor(minutes / 1440), 'day'] as const;
  return new Intl.RelativeTimeFormat(language, { numeric: 'auto', style: 'narrow' }).format(-amount, unit);
}

export function useLiveWork() {
  return useQuery({
    queryKey: ['hq', 'live'],
    // Asks again every five seconds while HQ is on screen, and never in the background.
    refetchInterval: 5000,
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
