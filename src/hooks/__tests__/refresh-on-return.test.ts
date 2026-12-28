import { expect, it } from 'vitest';
import { refreshOnReturn } from '@/hooks/use-dehub-profile';

const state = (pages: number, age: number) => ({ state: { data: { pages: Array(pages).fill({}) }, dataUpdatedAt: Date.now() - age } });

it('asks for newer posts when coming back to a profile', () => {
  expect(refreshOnReturn(state(1, 60_000))).toBe('always');
});

it('keeps a list that is seconds old, and one read past its first page', () => {
  expect(refreshOnReturn(state(1, 1_000))).toBe(false);
  expect(refreshOnReturn(state(3, 60_000))).toBe(false);
});
