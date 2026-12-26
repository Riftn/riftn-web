import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const getIngestStatus = vi.fn();
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, opts: Record<string, unknown>) =>
      String(opts.defaultValue).replace(/\{\{(\w+)\}\}/g, (_m, k: string) => String(opts[k])),
  }),
}));
vi.mock('@/lib/api/dehub/livestream', () => ({ getIngestStatus: (id: string) => getIngestStatus(id) }));

import { SlowKeyframeNotice } from './SlowKeyframeNotice';

describe('SlowKeyframeNotice', () => {
  beforeEach(() => getIngestStatus.mockReset());

  it('tells an OBS streamer the wait and the fix when keyframes are far apart', async () => {
    getIngestStatus.mockResolvedValue({ isActive: true, keyframeSec: 4.17 });
    render(<SlowKeyframeNotice streamId="s1" />);
    await waitFor(() => expect(screen.getByTestId('slow-keyframe-notice')).toBeTruthy());
    expect(screen.getByText(/about 4 s/)).toBeTruthy();
    expect(screen.getByText(/Keyframe Interval 2/)).toBeTruthy();
  });

  it('stays hidden at 2 s, off air, or when the status cannot be read', async () => {
    for (const status of [{ isActive: true, keyframeSec: 2 }, { isActive: false, keyframeSec: 8 }, null]) {
      getIngestStatus.mockResolvedValue(status);
      const { unmount } = render(<SlowKeyframeNotice streamId="s1" />);
      await waitFor(() => expect(getIngestStatus).toHaveBeenCalled());
      await Promise.resolve();
      expect(screen.queryByTestId('slow-keyframe-notice')).toBeNull();
      unmount();
      getIngestStatus.mockReset();
    }
  });
});
