import { afterEach, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '@/contexts/LanguageContext';
import { BlogPostHeader } from '@/components/blog/BlogPostHeader';
import { ContentRenderer } from '@/components/blog/content/ContentRenderer';

afterEach(cleanup);

it('shows a guide quote as a quote, without the markdown marker', () => {
  render(<ContentRenderer text={'> **Short answer:** see [the list](/guides/top).\n> Second line.\n\nPlain 5 > 3 text.'} />);
  const quote = document.querySelector('blockquote');
  expect(quote?.textContent).toBe('Short answer: see the list. Second line.');
  expect(quote?.querySelector('strong')?.textContent).toBe('Short answer:');
  expect(screen.getByRole('link', { name: 'the list' }).getAttribute('href')).toBe('/guides/top');
  expect(screen.getByText('Plain 5 > 3 text.').tagName).toBe('P');
});

it('shows when a guide was last rewritten, and only then', () => {
  const post = { title: 'Guide', author: { name: 'Riftn Team' }, tags: [], readingTime: 6 } as never;
  const header = (revisedDate?: string) => (
    <LanguageProvider><MemoryRouter><BlogPostHeader post={post} displayDate="March 16, 2026" revisedDate={revisedDate} shareUrl="https://riftn.com/guides/guide" /></MemoryRouter></LanguageProvider>
  );
  const { rerender } = render(header('December 25, 2026'));
  expect(document.querySelector('header p')?.textContent).toContain('March 16, 2026 · Updated December 25, 2026 · 6');
  rerender(header());
  expect(document.querySelector('header p')?.textContent).toContain('March 16, 2026 · 6');
});
