import { describe, expect, it } from 'vitest';
import { CLEARLY_MORE_AUDIO, largestStoredBytes, savedRecordingStep } from '@/lib/stage-recording-keep';

// The copy saved on a device is the only copy of what it recorded until its
// own upload goes through. Nothing else may talk it into deleting it.

const base = { ended: true, mine: true, old: false, filed: false, savedBytes: 8_000_000, storedBytes: null };

describe('a stage recording saved on this device', () => {
  it('is sent when the stage is over and nothing is filed', () => {
    expect(savedRecordingStep(base)).toBe('upload');
  });

  it('is kept while the stage is still on the air', () => {
    expect(savedRecordingStep({ ...base, ended: false })).toBe('keep');
    expect(savedRecordingStep({ ...base, ended: false, old: true })).toBe('forget');
  });

  it('is kept for the account that hosted, and let go after days', () => {
    expect(savedRecordingStep({ ...base, mine: false })).toBe('keep');
    expect(savedRecordingStep({ ...base, mine: false, filed: true, storedBytes: 964 })).toBe('keep');
    expect(savedRecordingStep({ ...base, mine: false, old: true })).toBe('forget');
  });

  it('replaces a scrap filed from another device with the whole stage', () => {
    expect(savedRecordingStep({ ...base, filed: true, storedBytes: 2_422 })).toBe('upload');
    expect(savedRecordingStep({ ...base, filed: true, storedBytes: 0 })).toBe('upload');
  });

  it('is never deleted on the word of a filed recording alone', () => {
    // About the same audio is filed already: the upload went through and the
    // tab closed before it could tidy up.
    expect(savedRecordingStep({ ...base, filed: true, storedBytes: 8_000_000 })).toBe('keep');
    expect(savedRecordingStep({ ...base, filed: true, storedBytes: 8_000_000 / CLEARLY_MORE_AUDIO })).toBe('keep');
    // A scrap here, the whole stage filed from the phone.
    expect(savedRecordingStep({ ...base, savedBytes: 964, filed: true, storedBytes: 8_000_000 })).toBe('keep');
    // What is filed could not be read: no way to tell, so nothing is lost.
    expect(savedRecordingStep({ ...base, filed: true, storedBytes: null })).toBe('keep');
    expect(savedRecordingStep({ ...base, filed: true, storedBytes: 8_000_000, old: true })).toBe('forget');
  });

  it('measures what is filed by its biggest file', () => {
    expect(largestStoredBytes([])).toBe(0);
    expect(largestStoredBytes([
      { metadata: { size: 964 } }, { metadata: { size: 2422 } }, { metadata: null }, {},
    ])).toBe(2422);
  });
});
