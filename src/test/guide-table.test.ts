import { describe, expect, it } from 'vitest';
import { guideTable } from '@/lib/guide-table';
import { creatorDecisionGuides } from '@/data/posts/creatorDecisionGuides';

describe('guide tables', () => {
  it('keeps headings separate from rows and rejects malformed tables', () => {
    const header = ['| Type | Price |', '| --- | --- |'];
    expect(guideTable([...header, '| Post | Free |'])).toEqual({
      head: ['Type', 'Price'], body: [['Post', 'Free']],
    });
    expect(guideTable([...header, '| Missing |'])).toBeNull();
    expect(guideTable(['![Poster|avatar](/image.png)'])).toBeNull();
  });

  it.each(creatorDecisionGuides.filter(guide => guide.content.includes('\n|')))('renders every comparison in $slug', ({ content, slug }) => {
    const blocks = content.trim().split('\n\n').filter(block => block.startsWith('|'));
    const paired = [
      'riftn-vs-nostr-censorship-resistance-token-incentives',
      'protect-your-live-community',
      'riftn-vs-discord-vs-telegram',
    ];
    expect(blocks).toHaveLength(paired.includes(slug) ? 2 : 1);
    for (const block of blocks) {
      expect(guideTable(block.split('\n'))?.body.length).toBeGreaterThanOrEqual(3);
    }
  });
});
