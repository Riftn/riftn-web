import { expect, it } from 'vitest';
import { ago, beats, covering, landed, newest, step, type Work } from './live';

const work = (over: Partial<Work>): Work => ({ id: '1', app: 'web', title: 'Menu', stage: 'review', startedAt: '2026-01-01T00:00:00Z', at: '2026-01-01T00:00:00Z', ...over });

it('names the step a change has really reached', () => {
  expect(step(work({ stage: 'building' }))).toBe('building');
  expect(step(work({}))).toBe('review');
  expect(step(work({ checks: 'running' }))).toBe('testing');
  expect(step(work({ checks: 'failed' }))).toBe('fixing');
  expect(step(work({ stage: 'merged', checks: 'passed' }))).toBe('merged');
  expect(step(work({ stage: 'released' }))).toBe('live');
});
it('gives each desk only its own apps', () => {
  const items = [work({}), work({ app: 'mobile' }), work({ app: 'xbox' })];
  expect(beats.map(chosen => covering(items, chosen).length)).toEqual([3, 1, 1, 1, 3]);
});
it('finds the latest change and says how old it is', () => {
  const late = work({ id: '2', at: '2026-01-01T02:00:00Z' });
  expect(newest([work({}), late])).toBe(late);
  expect(newest([])).toBeUndefined();
  expect(ago('2026-01-01T00:00:00Z', '2026-01-01T02:10:00Z', 'en')).toContain('2');
  expect(ago('2026-01-01T03:00:00Z', '2026-01-01T02:10:00Z', 'en')).toBe('this minute');
});
it('cheers once for each new version, never for one you already had', () => {
  const at = '2026-01-01T02:00:00Z', none = { open: 0, done: 0 };
  const look = (site: string, phones?: { id: string; at?: string }) => ({ asOf: at, items: [], apps: { web: none, mobile: none, tv: none, xbox: none }, releases: { site: { id: site }, ...(phones ? { phones } : {}) } });
  const seen = new Set<string>();
  expect(landed(look('a', { id: '1', at: '2026-01-01T01:00:00Z' }), seen, true)).toEqual([]);
  expect(landed(look('a'), seen, false)).toEqual([]);
  expect(landed(look('b', { id: '2', at }), seen, false)).toEqual(['site', 'phones']);
  expect(landed(look('a', { id: '1' }), seen, false)).toEqual([]);
  expect(landed(look('c', { id: '3', at: '2026-01-01T01:55:00Z' }), new Set(), true)).toEqual(['phones']);
});
