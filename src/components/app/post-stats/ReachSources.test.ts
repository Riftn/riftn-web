import { describe, expect, it } from 'vitest';
import { defaultCustomDays, reachWindow, sourceRows } from './ReachSources';
import { SAMPLE_POST_STATS, SAMPLE_TEXT_POST_STATS } from './sample-stats';
import { rangeForDays } from './range';

describe('reachWindow', () => {
  it('uses the server totals for preset ranges', () => {
    const w = reachWindow(SAMPLE_TEXT_POST_STATS, '7')!;
    expect(w.reach.impressions).toBe(3900);
    expect(w.engaged).toEqual({ sessions: 520, seconds: 18_200, avgSeconds: 35, finishedPct: 58 });
    expect(w.people).toBe(520 + 250 + 90 + 230 + 110 + 40);
  });

  it('adds up the picked days for a custom range', () => {
    const w = reachWindow(SAMPLE_POST_STATS, 'custom', { from: '2026-12-02', to: '2026-12-03' })!;
    expect(w.reach.impressions).toBe(3200);
    expect(w.reach.bySource.feed).toBe(492);
    expect(w.reach.views).toBe(330 + 162 + 150 + 59 + 100 + 56 + 60 + 41 + 30 + 20 + 25 + 17);
    expect(w.engaged).toEqual({ sessions: 700, seconds: 69_840, avgSeconds: 100, finishedPct: 30 });
    expect(w.people).toBe(250 + 90 + 110 + 40);
  });

  it('needs per-day numbers for a custom range', () => {
    const { sources, engaged, daily } = SAMPLE_POST_STATS;
    expect(reachWindow({ sources: { ...sources!, daily: undefined }, engaged, daily }, 'custom', { from: '2026-12-01', to: '2026-12-03' })).toBeNull();
  });

  it('picks the last two weeks (or since posting) as the default custom range', () => {
    expect(defaultCustomDays(['2026-12-01', '2026-12-02', '2026-12-03'])).toEqual({ from: '2026-12-01', to: '2026-12-03' });
    const days = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`);
    expect(defaultCustomDays(days)).toEqual({ from: '2026-11-17', to: '2026-11-30' });
  });

  it('other tabs never see a Reach-only range', () => {
    expect(rangeForDays('24h')).toBe('7');
    expect(rangeForDays('custom')).toBe('30');
    expect(rangeForDays('90')).toBe('90');
  });
});

describe('sourceRows', () => {
  const all = { feed: 71, notification: 5, chat: 4, link: 1, other: 3 };
  const list = (rows: ReturnType<typeof sourceRows>) => rows.map(r => `${r.key} ${r.n}`);

  it('keeps every place the post was ever seen, with 0 when unused in the range', () => {
    const rows = sourceRows({ feed: 2, chat: 2, other: 2 }, all);
    expect(list(rows)).toEqual(['feed 2', 'chat 2', 'notification 0', 'link 0', 'other 2']);
    expect(rows.reduce((sum, r) => sum + r.pct, 0)).toBe(100);
    expect(list(sourceRows({}, all))).toEqual(['feed 0', 'notification 0', 'chat 0', 'link 0', 'other 0']);
  });

  it('stays empty for a post nobody has viewed', () => {
    expect(sourceRows({}, {})).toEqual([]);
  });
});
