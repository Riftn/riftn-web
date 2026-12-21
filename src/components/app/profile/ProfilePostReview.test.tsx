import { cleanup, fireEvent, render } from '@testing-library/react';
import { beforeAll, afterEach, expect, it } from 'vitest';
import { ProfilePostReview } from './ProfilePostReview';
import type { ReviewContext } from '../../../lib/profile-post-review';

const context: ReviewContext = {
  viewer: 'Owner', profile: 'owner',
  posts: [
    { tokenId: 1, title: 'A', kind: 'post', authorAddress: 'owner' },
    { tokenId: 2, title: 'B', kind: 'image', isOwner: true },
    { tokenId: 3, title: 'Other', kind: 'video', authorAddress: 'other' },
  ],
};

// jsdom does not implement the modal dialog methods.
beforeAll(() => {
  const proto = HTMLDialogElement.prototype;
  const { showModal, close } = proto;
  proto.showModal = function () { this.open = true; };
  proto.close = function () { this.open = false; };
  return () => { Object.assign(proto, { showModal, close }); };
});

afterEach(cleanup);

it('only offers owned rows, reviews in tap order and cancels without changing posts', () => {
  const ui = render(<ProfilePostReview context={context} />);
  const press = (name: string) => fireEvent.click(ui.getByRole('button', { name }));
  press('Select posts');
  expect(ui.getByRole('button', { name: 'Review' }).hasAttribute('disabled')).toBe(true);
  expect(ui.getAllByRole('checkbox')).toHaveLength(2);
  fireEvent.click(ui.getByText('B'));
  fireEvent.click(ui.getByText('A'));
  press('Review');
  expect(ui.getAllByRole('checkbox')[0].getAttribute('aria-label')).toMatch(/^B,/);
  fireEvent.click(ui.getByText('B'));
  expect(ui.getByRole('status').textContent).toBe('1 selected');
  press('Cancel');
  press('Select posts');
  expect(ui.getByRole('status').textContent).toBe('0 selected');
});

it('prunes unavailable selections on refresh and ends review on account changes', () => {
  const ui = render(<ProfilePostReview context={context} />);
  fireEvent.click(ui.getByText('Select posts'));
  fireEvent.click(ui.getByText('A'));
  fireEvent.click(ui.getByText('Review'));
  ui.rerender(<ProfilePostReview context={{ ...context, posts: context.posts.slice(1) }} />);
  ui.rerender(<ProfilePostReview context={context} />);
  expect(ui.getByRole('status').textContent).toBe('0 selected');
  ui.rerender(<ProfilePostReview context={{ ...context, viewer: 'other' }} />);
  expect(ui.queryByText('Select posts')).toBeNull();
});
