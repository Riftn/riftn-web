import { describe, expect, it } from 'vitest';
import { cleanVideoTexts, finishedAspect, overlaySize, boxInk } from './video-text';
import { hasVideoEdits, videoEditsPayload } from './video-edits';

describe('video text', () => {
  it('keeps only texts with words', () => {
    expect(cleanVideoTexts([{ id: 'a', text: '  ', x: 0.5, y: 0.5, size: 0.08, color: '#fff', style: 'bold' }])).toBeUndefined();
    expect(cleanVideoTexts([{ id: 'a', text: 'hi \n', x: 0.5, y: 0.5, size: 0.08, color: '#fff', style: 'bold' }])?.[0].text).toBe('hi');
  });

  it('sizes the picture to the finished frame', () => {
    expect(finishedAspect(1920, 1080, 90)).toBeCloseTo(9 / 16);
    expect(finishedAspect(1920, 1080, 0, { w: 0.5, h: 1 })).toBeCloseTo(8 / 9);
    expect(overlaySize(9 / 16)).toEqual({ w: 1080, h: 1920 });
    expect(overlaySize(16 / 9)).toEqual({ w: 1920, h: 1080 });
  });

  it('picks readable ink on a box', () => {
    expect(boxInk('#FFFFFF')).toBe('#111114');
    expect(boxInk('#111114')).toBe('#FFFFFF');
  });

  it('counts pieces and words as edits, and sends pieces to the server', () => {
    expect(hasVideoEdits({ texts: [{ id: 'a', text: 'hi', x: 0.5, y: 0.5, size: 0.08, color: '#fff', style: 'bold' }] })).toBe(true);
    expect(videoEditsPayload({ keep: [[0, 2], [4, 6]] })).toEqual({ keep: [[0, 2], [4, 6]] });
    expect(videoEditsPayload({ keep: [[0, 2]] })).toBeNull();
  });
});
