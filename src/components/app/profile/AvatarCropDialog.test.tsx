import { useProfileImageMenu } from './useProfileImageMenu';
import { avatarFormat } from './avatar-format';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { avatarCrop } from './avatar-crop';
import { AvatarCropDialog } from './AvatarCropDialog';

vi.mock('@/components/app/chat/message-menu-kit', () => ({ useMenuPoint: () => ({}) }));
vi.mock('@/components/app/chat/MessageMenu', () => ({
  MessageMenu: ({ actions }: { actions: { key: string; onSelect: () => void }[] }) => {
    const edit = actions.find(action => action.key === 'reposition');
    return edit ? <button onClick={edit.onSelect}>Edit current</button> : null;
  },
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_: string, fallback: string) => fallback }) }));
vi.mock('@/lib/media-url', () => ({ cdnImageSource: () => 'https://example.invalid/original' }));
vi.mock('@/lib/profile-image-edit', () => ({ PROFILE_IMAGE_MAX_BYTES: { avatar: 5242880 } }));
vi.mock('@/components/ui/dialog', () => ({
  Dialog: 'section', DialogContent: 'div', DialogTitle: 'h2', DialogDescription: 'p',
}));

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it('keeps zoom and movement within the original in both orientations', () => {
  expect(avatarCrop({ width: 800, height: 400 }, { x: 400, y: 200, zoom: 1 }))
    .toEqual({ left: 200, top: 0, side: 400 });
  expect(avatarCrop({ width: 400, height: 800 }, { x: -50, y: 900, zoom: 2 }))
    .toEqual({ left: 0, top: 600, side: 200 });
});

it.each(['Cancel', 'Save'])('only delivers edited pixels on Save when choosing %s', async choice => {
  const onSave = vi.fn();
  const onCancel = vi.fn();
  const drawImage = vi.fn();
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage, clearRect: vi.fn() } as unknown as ReturnType<HTMLCanvasElement['getContext']>);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(cb => cb(new Blob(['crop'], { type: 'image/jpeg' })));
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, blob: async () => ({ slice: () => ({ arrayBuffer: async () => new Uint8Array([255, 216, 255]).buffer }) }) })));
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 800, height: 400, close: vi.fn() })));
  render(<AvatarCropDialog url="preview" onSave={onSave} onCancel={onCancel} />);
  await waitFor(() => expect(drawImage).toHaveBeenCalled());
  expect(fetch).toHaveBeenCalledWith('https://example.invalid/original', expect.objectContaining({ credentials: 'omit' }));
  fireEvent.keyDown(screen.getByLabelText('Reposition'), { key: 'ArrowRight' });
  expect(drawImage.mock.lastCall?.slice(1, 5)).toEqual([184, 0, 400, 400]);
  expect(onSave).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText(choice));
  expect(onSave).toHaveBeenCalledTimes(choice === 'Save' ? 1 : 0);
  expect(onCancel).toHaveBeenCalledTimes(choice === 'Cancel' ? 1 : 0);
});

it('refuses a GIF served as a still photo before decoding or saving it', async () => {
  const onSave = vi.fn();
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: true, blob: async () => ({ slice: () => ({ arrayBuffer: async () => new TextEncoder().encode('GIF89a').buffer }) }),
  })));
  vi.stubGlobal('createImageBitmap', vi.fn());
  render(<AvatarCropDialog url="preview.jpg" onSave={onSave} onCancel={vi.fn()} />);
  await screen.findByText('This picture could not be edited.');
  expect(createImageBitmap).not.toHaveBeenCalled();
  expect(onSave).not.toHaveBeenCalled();
});

it('drops an encoded file if the owner changes while Save is pending', async () => {
  const onSave = vi.fn();
  let finish!: BlobCallback;
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage: vi.fn(), clearRect: vi.fn(),
  } as unknown as ReturnType<HTMLCanvasElement['getContext']>);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(cb => { finish = cb; });
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, blob: async () => ({
    slice: () => ({ arrayBuffer: async () => new Uint8Array([255, 216, 255]).buffer }),
  }) })));
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 100, height: 100, close: vi.fn() })));
  function Menu({ owner }: { owner?: string }) {
    return useProfileImageMenu({
      owner, kind: 'avatar', canEdit: !!owner, hasImage: true, imageUrl: 'same.jpg', onFile: onSave,
    }).menu;
  }
  const view = render(<Menu />);
  expect(screen.queryByText('Edit current')).toBeNull();
  view.rerender(<Menu owner="first" />);
  fireEvent.click(screen.getByText('Edit current'));
  const save = screen.getByRole('button', { name: 'Save' });
  await waitFor(() => expect(save.hasAttribute('disabled')).toBe(false));
  fireEvent.click(save);
  view.rerender(<Menu owner="second" />);
  expect(screen.queryByText('Save')).toBeNull();
  finish(new Blob(['crop'], { type: 'image/jpeg' }));
  expect(onSave).not.toHaveBeenCalled();
});

it('requires a known still format, including an unambiguous PNG or WebP header', () => {
  const bytes = (s: string) => Uint8Array.from(s, c => c.charCodeAt(0));
  const png = '\x89PNG\r\n\x1a\n\0\0\0\rIHDR' + '0'.repeat(17);
  expect(avatarFormat(bytes(png))).toBeNull();
  expect(avatarFormat(bytes(png + '0000acTL'))).toBeNull();
  expect(avatarFormat(bytes(png + '0000IDAT'))).toBe('image/png');
  expect(avatarFormat(bytes('RIFF0000WEBPVP8X0000\x02' + '0'.repeat(9)))).toBeNull();
  expect(avatarFormat(bytes('<svg/>'))).toBeNull();
});
