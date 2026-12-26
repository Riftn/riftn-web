import { render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { PhotoPosition } from '@/components/app/cards/PhotoPosition';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values: { current: number; total: number }) =>
      key === 'chatSearch.photo' ? 'Photo' : `${values.current} of ${values.total}`,
  }),
}));

it('moves the active dot and announces the position in a bounded window', () => {
  const view = render(<PhotoPosition index={0} total={12} />);
  const status = view.getByRole('status');
  const dots = () => status.querySelectorAll('span[aria-hidden="true"]');
  expect(status).toHaveTextContent('Photo 1 of 12');
  expect(dots()).toHaveLength(7);
  expect(dots()[0]).toHaveStyle({ width: '6px' });
  view.rerender(<PhotoPosition index={7} total={12} />);
  expect(status).toHaveTextContent('Photo 8 of 12');
  expect(dots()[3]).toHaveStyle({ width: '6px' });
  view.rerender(<PhotoPosition index={7} total={3} />);
  expect(status).toHaveTextContent('Photo 3 of 3');
  expect(dots()).toHaveLength(3);
  expect(dots()[2]).toHaveStyle({ width: '6px' });
});
