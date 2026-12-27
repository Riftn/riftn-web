import { describe, expect, it } from 'vitest';
import type { GenerationJob } from '@/store/generationStore';
import { mergeLibrary, steadyLink } from './libraryMerge';

const NOW = Date.UTC(2026, 11, 26, 12);
const link = (path: string, hoursLeft: number, n = 0) =>
  `https://db.example/storage/v1/object/sign/creator-assets/${path}?token=e30.${btoa(JSON.stringify({ exp: NOW / 1000 + hoursLeft * 3600, n }))}.x`;
const job = (id: string, extra: Partial<GenerationJob> = {}): GenerationJob => ({
  id, kind: 'image', prompt: '', resolvedPrompt: '', model: 'm', modelName: 'M', aspect: '1:1', status: 'done', stage: '', createdAt: 1, ...extra,
});

describe('steadyLink', () => {
  it('keeps the link on screen while it still works', () => {
    expect(steadyLink(link('w/a/original', 20), link('w/a/original', 24, 1), NOW)).toBe(link('w/a/original', 20));
  });
  it('takes the new one when the old is about to run out, is another file, or carries no date', () => {
    const fresh = link('w/a/original', 24, 1);
    expect(steadyLink(link('w/a/original', 0.5), fresh, NOW)).toBe(fresh);
    expect(steadyLink(link('w/b/original', 20), fresh, NOW)).toBe(fresh);
    expect(steadyLink('https://fal.media/a.png', fresh, NOW)).toBe(fresh);
    expect(steadyLink(undefined, fresh, NOW)).toBe(fresh);
  });
  it('never brings back a link the account no longer has', () => {
    expect(steadyLink(link('w/a/original', 20), undefined, NOW)).toBeUndefined();
  });
});

describe('mergeLibrary', () => {
  it('takes what the account knows and keeps the picture on screen', () => {
    const [merged] = mergeLibrary([], [job('a', { url: link('w/a/original', 24, 1), cloudSaved: true, favorite: true })], [job('a', { url: link('w/a/original', 20) })], NOW);
    expect(merged).toMatchObject({ favorite: true, cloudSaved: true, url: link('w/a/original', 20) });
  });
  it('leaves a running job alone and puts the newest first', () => {
    const ids = mergeLibrary([], [job('old', { createdAt: 1, cloudSaved: true }), job('new', { createdAt: 3, cloudSaved: true })], [job('run', { status: 'running', createdAt: 2 })], NOW);
    expect(ids.map(({ id, status }) => [id, status])).toEqual([['new', 'done'], ['run', 'running'], ['old', 'done']]);
  });
});
