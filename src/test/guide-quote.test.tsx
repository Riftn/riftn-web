import { afterEach, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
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
