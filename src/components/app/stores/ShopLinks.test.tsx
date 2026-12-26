import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { ShopLinks } from './ShopLinks';

const query = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/use-stores', () => ({ usePublicShops: query }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

it('links directly to a shop with no products, falls back on image errors and drops stale links', () => {
  const shop = { id: 'a', name: 'Blue Door', avatar_url: '/missing.jpg' };
  const data = { pages: [{ shops: [shop] }] };
  const more = vi.fn();
  query.mockReturnValue({ data, hasNextPage: true, fetchNextPage: more });
  const view = () => <MemoryRouter><ShopLinks /></MemoryRouter>;
  const { rerender } = render(view());
  const link = screen.getByRole('link', { name: shop.name });
  expect(link.getAttribute('href')).toBe('/stores/a');
  fireEvent.error(link.querySelector('img')!);
  expect(screen.getByText('BD')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'common.loadMore' }));
  expect(more).toHaveBeenCalledOnce();
  query.mockReturnValue({ data, isError: true });
  rerender(view());
  expect(screen.queryByRole('link')).toBeNull();
  expect(screen.getByRole('button', { name: 'common.retry' })).toBeTruthy();
});
