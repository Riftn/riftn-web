import { beforeEach, describe, expect, it } from 'vitest';
import { readWideVideoMode, writeWideVideoMode } from './wide-video-mode';

const OLD = 'dehub.wideVideoMode';

describe('long form media on wide screens', () => {
  beforeEach(() => localStorage.clear());

  it('starts on Ambient', () => {
    expect(readWideVideoMode()).toBe('ambient');
  });

  it('keeps an earlier Glass rails pick and moves everyone else to Ambient', () => {
    localStorage.setItem(OLD, 'rails');
    expect(readWideVideoMode()).toBe('rails');
    localStorage.setItem(OLD, 'standard');
    expect(readWideVideoMode()).toBe('ambient');
  });

  it('follows a new pick over the earlier one', () => {
    localStorage.setItem(OLD, 'rails');
    writeWideVideoMode('ambient');
    expect(readWideVideoMode()).toBe('ambient');
    writeWideVideoMode('standard');
    expect(readWideVideoMode()).toBe('standard');
  });
});
