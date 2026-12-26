import { describe, expect, it } from 'vitest';
import { jobErrorText, stageWithoutTime } from './jobText';

describe('jobErrorText', () => {
  it('keeps a readable reason and says tokens', () => {
    expect(jobErrorText("That prompt was blocked by the model's safety filter. Try describing it differently.", 'tokens'))
      .toBe("That prompt was blocked by the model's safety filter. Try describing it differently.");
    expect(jobErrorText('Not enough DHB', 'tokens')).toBe('Not enough tokens');
    expect(jobErrorText('This model accepts up to 500 prompt characters.', 'tokens')).toBe('This model accepts up to 500 prompt characters.');
  });
  it('leaves the supplier out', () => {
    expect(jobErrorText('Video generation failed on fal.ai', 'tokens')).toBe('Video generation failed');
    expect(jobErrorText('Video generation failed on kie.ai', 'tokens')).toBe('Video generation failed');
  });
  it('never shows code, links or status numbers', () => {
    for (const raw of ['{"detail":[{"msg":"bad"}]}', '<!DOCTYPE html>', 'Edge Function returned a non-2xx status code',
      'TypeError: x is not a function', 'Failed to fetch', 'Upstream 502', 'fal.ai 422: bad', '', undefined]) {
      expect(jobErrorText(raw, 'tokens')).toBeNull();
    }
  });
});

describe('stageWithoutTime', () => {
  it('drops the count and keeps the words, wherever the language puts it', () => {
    expect(stageWithoutTime('Rendering (41s)')).toBe('Rendering');
    expect(stageWithoutTime("(41'lar) Çizdirin")).toBe('Çizdirin');
    expect(stageWithoutTime('Painting the frame')).toBe('Painting the frame');
    expect(stageWithoutTime('')).toBe('');
  });
});
