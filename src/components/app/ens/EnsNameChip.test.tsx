import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderChatTextWithLinks, renderTextWithLinks } from '@/components/app/TranslatableText';
import { isEnsName } from './EnsNameChip';

describe('.eth names in text', () => {
  it('knows a name from a website', () => {
    expect(isEnsName('nick.eth')).toBe(true);
    expect(isEnsName('pay.nick.eth')).toBe(true);
    expect(isEnsName('nick.eth.limo')).toBe(false);
    expect(isEnsName('nick.eth/path')).toBe(false);
    expect(isEnsName('ens.domains')).toBe(false);
  });

  it('shows a name chip in posts, comments and chats, and keeps the full stop', () => {
    const client = new QueryClient({ defaultOptions: { queries: { enabled: false } } });
    for (const render_ of [renderTextWithLinks, renderChatTextWithLinks]) {
      const { container, unmount } = render(
        <QueryClientProvider client={client}><p>{render_('ask nick.eth.')}</p></QueryClientProvider>,
      );
      const chip = container.querySelector('[data-ens-chip]');
      expect(chip?.textContent).toContain('nick.eth');
      expect(container.querySelector('a[href*="nick.eth"]')).toBeNull();
      expect(container.textContent).toBe('ask Nnick.eth.');
      unmount();
    }
  });

  it('stays plain text where there is no data provider', () => {
    const { container } = render(<p>{renderChatTextWithLinks('ask nick.eth')}</p>);
    expect(container.textContent).toBe('ask nick.eth');
    expect(container.querySelector('[data-ens-chip]')).toBeNull();
  });
});
