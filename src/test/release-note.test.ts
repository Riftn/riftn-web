import { describe, expect, it } from 'vitest';
import { cleanTitle, isReaderNote, releaseNote } from '@/lib/release-note';

describe('release note for the update toast', () => {
  it.each([
    'Publish Riftn web client updates through 2cd4f583a5 (#5884)',
    'Check Riftn web revision 10eb41cc847b81c7320571ba61ffbba577250757',
    'Update Riftn Web client snapshot to 042d11b2fc23',
    'Deploy revision 12345678',
    "Merge branch 'main' into fix/toast",
    'Merge pull request #12 from riftn/fix-toast',
    'fix/update-toast-wording',
    'Release from fix/update-toast',
    'sidebar-spacing',
    'toasts.new_version_available',
    'Show toasts.refresh in the menu',
    'Fix new_version_available',
    '{{count}} new posts',
    'undefined',
    'Back to 502b6fe0',
    '',
  ])('never shows %j', (line) => {
    expect(isReaderNote(line)).toBe(false);
    expect(releaseNote(line)).toBe('');
  });

  it.each([
    ['Video posts: Comment opens the comment box on desktop and iPad (#6276)', 'Video posts: Comment opens the comment box on desktop and iPad'],
    ['Faster Home on phones (#6270)', 'Faster Home on phones'],
    ['fix(live): chat no longer jumps', 'Chat no longer jumps'],
    ['Refresh the look of riftn.com on phones', 'Refresh the look of riftn.com on phones'],
    ['Update the Wrap up page with new art', 'Update the Wrap up page with new art'],
  ])('shows %j', (line, shown) => expect(releaseNote(line)).toBe(shown));

  it('lists the merges a bundled release carries, as many as fit', () => {
    const body = [
      'Riftn revision: 2cd4f583a52718d96d80d000cd94dc2e12e1a58c',
      'What changed: Stories viewer in-place controls (#6295)',
      'What changed: Block a spoofed token check (#6294)',
      'What changed: Stories viewer in-place controls (#6293)',
      'What changed: Faster Home on phones (#6270)',
      `What changed: ${'Very long line '.repeat(9)}`,
    ].join('\n');
    expect(releaseNote('Publish Riftn web client updates through 2cd4f583a5 (#5884)', body))
      .toBe('Stories viewer in-place controls. Faster Home on phones');
  });

  it('says nothing about safety fixes and keeps one long title inside the toast', () => {
    expect(cleanTitle('Fix a login bypass (#1)')).toBe('');
    expect(releaseNote('Long words '.repeat(30)).length).toBeLessThanOrEqual(140);
  });
});
