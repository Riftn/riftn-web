import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { expect, it, vi } from 'vitest';
import { EditionOptions } from './EditionOptions';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const show = (value = {}) => {
  const onChange = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <EditionOptions value={value} onChange={onChange} />
    </QueryClientProvider>,
  );
  return onChange;
};

it('switches between one full NFT and any number of fractions', () => {
  const onChange = show();
  expect(onChange.mock.lastCall?.[0].supply).toBe(1000);
  fireEvent.click(screen.getByText('collect.fullNft'));
  expect(onChange.mock.lastCall?.[0].supply).toBe(1);
  expect(screen.queryByRole('textbox')).toBeNull();
  fireEvent.click(screen.getByText('fractions.title'));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '250' } });
  expect(onChange.mock.lastCall?.[0].supply).toBe(250);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '' } });
  expect(onChange.mock.lastCall?.[1]).toBe(false);
});

it('keeps what was chosen earlier', () => {
  const onChange = show({ supply: 1, royalties: [{ address: `0x${'a'.repeat(40)}`, bps: 200 }] });
  expect(onChange.mock.lastCall?.[0]).toMatchObject({ supply: 1, royalties: [{ bps: 200 }] });
});
