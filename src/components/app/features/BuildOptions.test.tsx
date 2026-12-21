// @vitest-environment jsdom
import React from 'react';
import { expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { OptionsPanel, OptionsTab } from './BuildOptions';

it('opens Options, marks only the poster, focuses the prompt and pages on demand', () => {
  const openPrompt = vi.fn();
  const loadMore = vi.fn();
  const select = vi.fn();
  const request = { id: 'r', title: 'Search', status: 'open', author_wallet_address: 'owner', is_private: false };
  const page = { viewer: 'owner', scope: 'all', cursor: null, nextCursor: 'next',
    items: [{ requestId: 'r', promptId: 'p' }] };
  const source = { viewer: 'owner', scope: 'all', pages: [page], visible: new Map([['r', request]]) };
  const props = { source, openPrompt, loadMore };
  const ui = render(<OptionsTab selected={false} onSelect={select} />);
  fireEvent.click(ui.getByText('Options'));
  expect(select).toHaveBeenCalledTimes(1);
  ui.rerender(<OptionsPanel {...props} />);
  expect(ui.getByText('Waiting for your answer')).toBeTruthy();
  fireEvent.click(ui.getByText('Search'));
  expect(openPrompt).toHaveBeenCalledWith('r', 'p');
  fireEvent.click(ui.getByText('Load more'));
  expect(loadMore).toHaveBeenCalledWith('next');
  ui.rerender(<OptionsPanel {...props} loading />);
  expect(ui.queryByText('Load more')).toBeNull();
  ui.rerender(<OptionsPanel {...props} source={{ ...source, viewer: 'other' }} />);
  expect(ui.queryByText('Search')).toBeNull();
  ui.rerender(<OptionsPanel {...props} source={{ ...source, viewer: 'other', pages: [{ ...page, viewer: 'other' }] }} />);
  expect(ui.getByText('Search')).toBeTruthy();
  expect(ui.queryByText('Waiting for your answer')).toBeNull();
  ui.unmount();
});
