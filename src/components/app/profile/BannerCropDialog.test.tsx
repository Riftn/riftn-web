import { render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { BannerCropDialog } from './BannerCropDialog';

const studio = vi.hoisted(() => ({ props: null as null | { lockRatio?: number; startTab?: string; onDone: (r: { file: File }[]) => void } }));
vi.mock('@/features/post/components/PhotoStudio', () => ({
  PhotoStudio: (props: NonNullable<typeof studio.props>) => { studio.props = props; return <p>editor</p>; },
}));

it('opens the photo editor held to the banner shape and hands back the crop', async () => {
  const picked = new File(['a'], 'a.jpg', { type: 'image/jpeg' });
  const cropped = new File(['b'], 'b.jpg', { type: 'image/jpeg' });
  const onApply = vi.fn();
  render(<BannerCropDialog file={picked} onCancel={vi.fn()} onApply={onApply} />);
  await waitFor(() => screen.getByText('editor'));
  expect(studio.props).toMatchObject({ lockRatio: 3, startTab: 'crop' });
  studio.props!.onDone([{ file: cropped }]);
  studio.props!.onDone([]);
  expect(onApply.mock.calls).toEqual([[cropped], [picked]]);
});
