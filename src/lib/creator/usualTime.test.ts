import { describe, expect, it } from 'vitest';
import type { GenerationJob } from '@/store/generationStore';
import { roughTime, usualSeconds } from './usualTime';

const done = (seconds: number, model = 'nano', kind: GenerationJob['kind'] = 'image') =>
  ({ status: 'done', kind, model, createdAt: 1000, finishedAt: 1000 + seconds * 1000 }) as GenerationJob;
const next = { kind: 'image', model: 'nano' } as const;

describe('how long it usually takes', () => {
  it('says nothing until there is something to go by', () => {
    expect(usualSeconds([], next)).toBeNull();
    expect(usualSeconds([done(20), done(20, 'other'), done(90, 'nano', 'video')], next)).toBeNull();
  });

  it('goes by the middle one, not by one that dragged on', () => {
    expect(usualSeconds([done(18), done(22), done(400)], next)).toBe(22);
  });

  it('leaves out work that was picked up hours later', () => {
    expect(usualSeconds([done(20), done(20), done(7200), done(0)], next)).toBe(20);
  });

  it('rounds to what a guess is worth', () => {
    expect(roughTime(2, 'en')).toBe('5 seconds');
    expect(roughTime(22, 'en')).toBe('20 seconds');
    expect(roughTime(64, 'en')).toBe('1 minute');
    expect(roughTime(130, 'en')).toBe('2 minutes');
    expect(roughTime(22, 'nl')).toContain('20');
    expect(roughTime(22, 'not a language')).toBe('20 seconds');
  });
});
