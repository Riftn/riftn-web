import { expect, it } from 'vitest';
import { readBuilderAnswer } from './api';

it('keeps what was done and sets the price apart', () => {
  expect(readBuilderAnswer('✅ Focus timer is live at https://focus.dhb.gg/ A timer with a daily streak. (Sonnet, $0.05)'))
    .toEqual({ text: 'A timer with a daily streak.', cost: 'Sonnet, $0.05', failed: false });
  expect(readBuilderAnswer('✅ Updated! Warmer colours (like paper). (Opus, $0.12)'))
    .toEqual({ text: 'Warmer colours (like paper).', cost: 'Opus, $0.12', failed: false });
  expect(readBuilderAnswer('✅ Updated! (Opus, on your key)').text).toBe('');
  expect(readBuilderAnswer('❌ Build failed: x').failed).toBe(true);
});
