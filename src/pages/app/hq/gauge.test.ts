import { describe, expect, it } from 'vitest';
import { levelOf } from './gauge';

describe('the server space bar', () => {
  it('worries from 75 and really worries from 85', () => {
    expect([0, 74.9, 75, 84.9, 85, 100].map(levelOf)).toEqual(['fine', 'fine', 'warn', 'warn', 'high', 'high']);
  });
});
