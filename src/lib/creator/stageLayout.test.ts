import { describe, expect, it } from 'vitest';
import type { GenerationJob } from '@/store/generationStore';
import { jobRatio, nextOnStage, STAGE_GAP, STAGE_SEATS, stageLayout } from './stageLayout';

const job = (id: string, status: GenerationJob['status'], createdAt: number, finishedAt?: number, hidden = false) => ({ id, status, createdAt, finishedAt, hidden });

describe('who is on the stage', () => {
  it('starts empty and leaves finished work in the row below', () => {
    expect(nextOnStage([], [job('a', 'done', 1, 2), job('b', 'failed', 3, 4)])).toEqual([]);
  });

  it('takes the runs of one press in the order they started, up to its seats', () => {
    const jobs = [6, 5, 4, 3, 2, 1].map((n) => job(`${n}`, 'running', n));
    expect(nextOnStage([], jobs)).toEqual(['1', '2', '3', '4']);
    expect(STAGE_SEATS).toBe(4);
  });

  it('keeps a finished picture until a newer run comes', () => {
    const done = job('a', 'done', 1, 10);
    expect(nextOnStage(['a'], [done])).toEqual(['a']);
    expect(nextOnStage(['a'], [job('b', 'running', 11), done])).toEqual(['b']);
  });

  it('never lets a run that was already waiting push off a picture that just came', () => {
    expect(nextOnStage(['a'], [job('b', 'running', 5), job('a', 'done', 1, 10)])).toEqual(['a']);
  });

  it('keeps one still being made beside a new one', () => {
    expect(nextOnStage(['a', 'b'], [job('c', 'running', 12), job('b', 'done', 1, 10), job('a', 'running', 1)])).toEqual(['a', 'c']);
  });

  it('lets go of what was cancelled or removed', () => {
    expect(nextOnStage(['a', 'b', 'c'], [job('a', 'cancelled', 1, 2), job('b', 'done', 1, 2, true)])).toEqual([]);
  });

  it('settles: asked again with its own answer, nothing changes', () => {
    const jobs = [job('c', 'running', 12), job('b', 'done', 1, 10), job('a', 'running', 1)];
    const once = nextOnStage(['a', 'b'], jobs);
    expect(nextOnStage(once, jobs)).toEqual(once);
  });
});

describe('the seats', () => {
  it.each([1, 2, 3, 4])('fill the width exactly with %i on it', (seats) => {
    for (const width of [336, 366, 1040]) {
      const { cells, height } = stageLayout(seats, 1, width, 844);
      expect(cells).toHaveLength(seats);
      expect(Math.min(...cells.map((c) => c.left))).toBe(0);
      expect(Math.max(...cells.map((c) => c.left + c.width))).toBe(width);
      expect(Math.max(...cells.map((c) => c.top + c.height))).toBe(height);
    }
  });

  it('stand two by two on a phone and side by side on a computer', () => {
    const phone = stageLayout(4, 1, 366, 844).cells;
    expect(new Set(phone.map((c) => c.top)).size).toBe(2);
    expect(phone[1].left - phone[0].width).toBeCloseTo(STAGE_GAP, 0);
    expect(new Set(stageLayout(4, 1, 1040, 900).cells.map((c) => c.top)).size).toBe(1);
  });

  it('never grow past the window or shrink past the words', () => {
    expect(stageLayout(1, 9 / 16, 366, 844).height).toBeLessThanOrEqual(844 * 0.6 + 1);
    expect(stageLayout(1, 21 / 9, 336, 844).height).toBeGreaterThanOrEqual(200);
    expect(stageLayout(1, null, 1040, 900).height).toBeLessThan(320);
  });

  it('knows the shape a job will come in', () => {
    expect(jobRatio({ kind: 'image', aspect: '16:9' })).toBeCloseTo(16 / 9);
    expect(jobRatio({ kind: 'video', aspect: 'auto' })).toBeCloseTo(16 / 9);
    expect(jobRatio({ kind: 'model3d', aspect: '' })).toBe(1);
    expect(jobRatio({ kind: 'audio', aspect: '1:1' })).toBeNull();
  });
});
