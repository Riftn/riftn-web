import { describe, expect, it } from 'vitest';
import { compactMissionStep, missionBoard, missionDeadline, splitTimeLeft } from './growthReport';

describe('community missions', () => {
  const data = {
    fetchedAt: '2024-03-01T00:04:00Z',
    totals: { registered: 4482, total: 6482 },
    active: { daily: 40, monthly: 800 },
    history: { days: [
      { date: '2024-02-26', registered: 4000, total: 3000, activeDaily: 90, activeMonthly: 300 },
      { date: '2024-02-27', registered: 4001, total: 4000, activeDaily: 120, activeMonthly: 400 },
      { date: '2024-02-28', registered: 4002, total: 5200, activeDaily: 260, activeMonthly: 520 },
      { date: '2024-02-29', registered: 4003, total: 6000, activeDaily: 210, activeMonthly: 760 },
    ] },
  };

  it('reads the same active counts and member total as the detail tiles', () => {
    const { missions } = missionBoard(data, { activeMonth: 12 });
    const [daily, members, monthly, agents] = missions;
    expect(daily.value).toBe(40);
    expect(members.value).toBe(6482);
    expect(monthly.value).toBe(800);
    expect(agents.value).toBe(12);
  });

  it('swaps the agents track for meaningful interactions once the server sends them', () => {
    expect(missionBoard(data, { activeMonth: 12 }).missions.map(m => m.key)).toContain('agents');
    const month = (date: string, n: number) => ({ date, registered: 1, interactions: { people: 1, count: 1, month: n } });
    const board = missionBoard({ ...data, interactions: { peopleToday: 31, month: 420 }, history: { days: [
      month('2024-01-30', 9900), month('2024-01-31', 10050), month('2024-02-28', 10001), month('2024-02-29', 10400), month('2024-03-01', 400),
    ] } });
    expect(board.missions.map(m => m.key)).toEqual(['activeDaily', 'registered', 'activeMonthly', 'interactions']);
    // A new month starts again; the months that made it stay finished.
    expect(board.missions[3]).toMatchObject({ value: 420, target: 500, percent: 84, peopleToday: 31, done: false });
    expect(board.finished.filter(f => f.key === 'interactions' && f.target === 10000).map(f => f.date)).toEqual(['2024-02-28', '2024-01-31']);
    // Could not be read: the card stays and says so.
    expect(missionBoard({ ...data, interactions: null }).missions[3]).toMatchObject({ key: 'interactions', value: null });
  });

  it('opens the first rung not yet reached, counting past days, not only today', () => {
    const [daily, members, monthly] = missionBoard(data).missions;
    // 100, 200 and 250 were all crossed in the history; today is still at 40.
    expect(daily.target).toBe(300);
    expect(daily.stage).toBe(4);
    expect(daily.remaining).toBe(260);
    expect(daily.best).toEqual({ value: 260, date: '2024-02-28' });
    expect(members.target).toBe(7500);
    expect(monthly.target).toBe(1000);
    expect(monthly.percent).toBe(80);
  });

  it('dates each finished rung from the history, or by month when the history starts above it', () => {
    const { finished } = missionBoard(data);
    const at = (key: string, target: number) => finished.find(f => f.key === key && f.target === target);
    expect(at('activeDaily', 100)).toMatchObject({ date: '2024-02-27', month: false });
    expect(at('activeDaily', 250)).toMatchObject({ date: '2024-02-28', month: false });
    expect(at('registered', 2500)).toMatchObject({ date: '2024-02', month: true });
    expect(at('registered', 5000)).toMatchObject({ date: '2024-02-28', month: false });
    expect(at('activeMonthly', 750)).toMatchObject({ date: '2024-02-29', month: false });
    expect(finished[0].date! >= finished[finished.length - 1].date!).toBe(true);
  });

  it('dates a rung crossed today, after the last snapshot', () => {
    const { finished } = missionBoard({ ...data, totals: { registered: 4482, total: 7600 } });
    expect(finished.find(f => f.key === 'registered' && f.target === 7500)).toMatchObject({ date: '2024-03-01', month: false });
  });

  it('leaves agent rungs undated and shows unavailable without counts', () => {
    const board = missionBoard({ ...data, active: undefined }, { activeMonth: 30 });
    expect(board.finished.filter(f => f.key === 'agents').map(f => f.date)).toEqual([null, null]);
    expect(board.missions[3].target).toBe(50);
    expect(board.missions[0].value).toBeNull();
    expect(board.missions[0].percent).toBeNull();
    expect(missionBoard(data).missions[3].value).toBeNull();
  });
});

describe('goal countdowns', () => {
  const now = Date.UTC(2026, 11, 24, 3, 39, 2);

  it('ends the day, the month and the year in UTC', () => {
    expect(missionDeadline('activeDaily', now)).toEqual({ clock: 'today', ends: Date.UTC(2026, 11, 25) });
    expect(missionDeadline('activeMonthly', now)).toEqual({ clock: 'month', ends: Date.UTC(2027, 0, 1) });
    expect(missionDeadline('agents', Date.UTC(2026, 1, 28, 23, 59, 59)).ends).toBe(Date.UTC(2026, 2, 1));
    expect(missionDeadline('registered', now)).toEqual({ clock: 'year', ends: Date.UTC(2027, 0, 1) });
  });

  it('starts the next day the moment one ends', () => {
    const midnight = Date.UTC(2026, 11, 25);
    expect(missionDeadline('activeDaily', midnight).ends).toBe(Date.UTC(2026, 11, 26));
  });

  it('splits the time left and never goes below zero', () => {
    expect(splitTimeLeft(Date.UTC(2027, 0, 1), now)).toEqual({ days: 7, hours: 20, minutes: 20, seconds: 58 });
    expect(splitTimeLeft(now, now + 5000)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 });
  });
});

it('keeps the active daily target and all non-daily steps on narrow screens', () => {
  const steps = [100, 200, 250, 300, 500, 750, 1000];
  for (const target of steps) {
    const visible = steps.filter(n => compactMissionStep({ key: 'activeDaily', target }, n));
    expect(visible).toContain(target);
    expect(visible.filter(n => n !== target)).toEqual([100, 250, 500, 750, 1000].filter(n => n !== target));
    expect(steps.every(n => compactMissionStep({ key: 'registered', target }, n))).toBe(true);
  }
});
