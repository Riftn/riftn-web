import { describe, expect, it } from 'vitest';
import { jobErrorText } from './jobText';
import { refusalIn, refusalText } from './refusal';

describe('refusals', () => {
  it('knows a refused job from a bad moment', () => {
    expect(refusalIn('fal.ai result error (422): {"detail":[{"msg":"no","type":"unsupported_image_format"}]}')).toBe('picture-unreadable');
    expect(refusalIn('fal.ai result error (422): {"detail":"no"}')).toBe('refused');
    expect(refusalIn('fal.ai result error (502): bad gateway')).toBeNull();
    expect(refusalIn('fal.ai status error (404): gone')).toBeNull();
    expect(refusalIn('Failed to fetch')).toBeNull();
  });
  it('says every reason in words the page will show', () => {
    for (const reason of ['picture-unreadable', 'picture-too-small', 'picture-too-large', 'not-allowed', 'refused']) {
      const text = refusalText(reason);
      expect(text).toBeTruthy();
      expect(jobErrorText(text, 'tokens')).toBe(text);
    }
    expect(refusalText('something-new')).toBeNull();
  });
});
