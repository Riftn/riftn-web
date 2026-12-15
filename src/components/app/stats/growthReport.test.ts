import { describe, expect, it } from 'vitest';
import { growthReport } from './growthReport';

describe('community milestones', () => {
  const data = {
    fetchedAt: '2024-03-01T00:04:00Z',
    totals: { registered: 4482, total: 6482 },
    active: { daily: 500, monthly: 800 },
    history: { days: Array.from({ length: 7 }, (_, i) => ({
      date: '2024-02-' + (23 + i), registered: 4000 + i,
      activeDaily: i, activeMonthly: 100,
    })) },
  };

  it('reads the same active counts and member total as the detail tiles', () => {
    const [daily, members, monthly] = growthReport(data);
    expect(daily.value).toBe(500);
    expect(monthly.value).toBe(800);
    expect(members.value).toBe(6482);
    expect(members.next).toBe(7500);
  });

  it('shows unavailable without active counts', () => {
    const [daily, , monthly] = growthReport({ ...data, active: undefined });
    expect(daily.value).toBeNull();
    expect(monthly.value).toBeNull();
  });

  it('preserves zero and requires consecutive UTC dates across leap day', () => {
    const [daily] = growthReport({ ...data, active: { daily: 0, monthly: 150 } });
    expect(daily.value).toBe(0);
    expect(daily.average).toBe(3);
    expect(daily.through).toBe('2024-02-29');
    expect(daily.delta).toBe(1);
    const history = { days: data.history.days.slice(1) };
    expect(growthReport({ ...data, history })[0].average).toBeNull();
  });
});
