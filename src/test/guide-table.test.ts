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

  it.each(creatorDecisionGuides.filter(guide => guide.content.includes('\n|')))('renders the comparison in $slug', ({ content }) => {
    const blocks = content.trim().split('\n\n').filter(block => block.startsWith('|'));
    expect(blocks).toHaveLength(1);
    expect(guideTable(blocks[0].split('\n'))?.body.length).toBeGreaterThanOrEqual(3);
  });
});
