import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { DmMediaStudio, type DmStudioItem } from './DmVideoStudio';

function Host({ onItem }: { onItem: (i: DmStudioItem) => void }) {
  const [item, setItem] = useState<DmStudioItem>({
    id: 'v1', file: new File(['x'], 'clip.mp4', { type: 'video/mp4' }), url: 'blob:clip', kind: 'video',
    duration: 10, options: {}, destruct: null, lockPrice: null,
  });
  return (
    <DmMediaStudio
      items={[item]}
      active={0}
      onActiveChange={() => undefined}
      onItemChange={(_i, patch) => setItem((v) => { const next = { ...v, ...patch }; onItem(next); return next; })}
      onRemoveItem={() => undefined}
      onClose={() => undefined}
      onConfirm={() => undefined}
      onlyTabs={['cover', 'trim', 'text']}
      initialTab="trim"
      allowTimer={false}
      allowSplit
    />
  );
}

it('splits at the playhead, deletes a piece, and adds text', () => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  let last: DmStudioItem | null = null;
  render(<Host onItem={(i) => { last = i; }} />);
  const video = document.querySelector('video') as HTMLVideoElement;
  Object.defineProperty(video, 'currentTime', { value: 4, writable: true });
  act(() => { fireEvent.click(screen.getByTestId('video-split')); });
  expect(last!.splits).toEqual([4]);
  // The second piece was picked by the split; take it out.
  act(() => { fireEvent.click(screen.getByTestId('video-piece-delete')); });
  expect(last!.dropped).toEqual([7]);
  expect(screen.getByText('Put back')).toBeTruthy();

  act(() => { fireEvent.click(screen.getByRole('tab', { name: /Text/ })); });
  act(() => { fireEvent.click(screen.getByTestId('video-text-add')); });
  fireEvent.change(screen.getByTestId('video-text-input'), { target: { value: 'Hello' } });
  expect(last!.texts?.[0].text).toBe('Hello');
  expect(document.querySelector('[data-video-text-layer]')?.textContent).toContain('Hello');
});
