import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { ArticleBody } from '@/components/app/article/ArticleBody';

vi.mock('@/components/app/cards/FeedLinkPreviews', () => ({ FeedLinkPreviews: () => null }));
vi.mock('@/lib/dehub-links', () => ({ parseDehubLink: () => null }));

afterEach(cleanup);

it('displays article data as a single semantic table and preserves the surrounding markup', async () => {
  const chart = '| Act | Time |\n|---|---:|\n| Opener | 8 pm |';
  const body = ['## Friday', '', chart, '', '```md', chart, '```', '', '## Friday', '', 'See [details](https://riftn.com/) here.'].join('\n');
  render(<ArticleBody body={body} />);
  expect(await screen.findByRole('table', {}, { timeout: 5000 })).toBeTruthy();
  expect(screen.getAllByRole('columnheader').map(el => el.textContent)).toEqual(['Act', 'Time']);
  expect(screen.getByRole('cell', { name: '8 pm' }).style.textAlign).toBe('right');
  expect(screen.getByRole('link', { name: 'details' }).getAttribute('href')).toBe('https://riftn.com/');
  expect(screen.getByRole('table').parentElement?.tabIndex).toBe(0);
  expect(document.querySelector('pre code')?.textContent?.trim()).toBe(chart);
  const headings = screen.getAllByRole('heading', { name: 'Friday' });
  expect(headings).toHaveLength(2);
  expect(headings[0].id).not.toBe(headings[1].id);
});
