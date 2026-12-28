// @vitest-environment node
import { expect, it } from 'vitest';
import { reportsNeeded } from '../../supabase/functions/report-broken-channel/threshold';

const NOW = Date.parse('2026-12-25T12:00:00Z');
it('believes a few viewers when our own check failed or is missing', () => {
  expect(reportsNeeded({ check_status: 'gone', last_checked_at: '2026-12-25T11:00:00Z' }, NOW)).toBe(3);
  expect(reportsNeeded({ check_status: null, last_checked_at: null }, NOW)).toBe(3);
  expect(reportsNeeded({ check_status: 'ok', last_checked_at: '2026-12-20T11:00:00Z' }, NOW)).toBe(3);
});
it('wants more of them for a channel that played a moment ago', () => {
  expect(reportsNeeded({ check_status: 'ok', last_checked_at: '2026-12-25T11:00:00Z' }, NOW)).toBe(10);
});
