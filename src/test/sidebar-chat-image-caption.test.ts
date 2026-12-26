import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * A picture posted with words carries the words in `content`. The docked
 * Public chat rendered only the picture for image lines, so the caption
 * vanished there while the full chat page showed it.
 */
describe('sidebar public chat image lines', () => {
  const src = readFileSync(resolve(__dirname, '../components/app/sidebar/SidebarChat.tsx'), 'utf8');

  it('renders the caption under the picture', () => {
    const start = src.indexOf("msg.message_type === 'image' && msg.image_url ? (");
    const end = src.indexOf("msg.message_type === 'gif'", start);
    expect(start).toBeGreaterThan(-1);
    const imageBranch = src.slice(start, end);
    expect(imageBranch).toContain('<PublicAttachment');
    expect(imageBranch).toContain('<SidebarMessageBody content={msg.content}');
  });
});
