import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ImportDetailsDialog } from './ImportDetailsDialog';

vi.mock('@/components/app/collect/EditionOptions', () => ({ EditionOptions: () => null }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/lib/api/dehub/youtube-import', () => ({
  previewImport: vi.fn(async (url: string) => ({ title: `Title of ${url}`, description: `Words of ${url}` })),
}));

const nameBox = () => screen.getByLabelText('converter.reviewName') as HTMLInputElement;
const wordsBox = () => screen.getByLabelText('converter.reviewDescription') as HTMLTextAreaElement;

describe('reviewing an import', () => {
  beforeEach(() => localStorage.clear());

  it('starts every link with its own title and description', async () => {
    const onConfirm = vi.fn();
    const dialog = (url: string | null) => (
      <ImportDetailsDialog open={!!url} url={url} mediaKind="video" onCancel={() => {}} onConfirm={onConfirm} />
    );
    const view = render(dialog('one'));
    await waitFor(() => expect(nameBox().value).toBe('Title of one'));
    fireEvent.change(nameBox(), { target: { value: 'My own title' } });
    fireEvent.change(wordsBox(), { target: { value: 'My own words' } });
    fireEvent.click(screen.getByText('converter.reviewConfirm'));
    expect(onConfirm).toHaveBeenCalledWith({ name: 'My own title', description: 'My own words', rotation: 0, removeAudio: false, isMusic: false, mint: false });

    view.rerender(dialog(null));
    view.rerender(dialog('two'));
    await waitFor(() => expect(nameBox().value).toBe('Title of two'));
    expect(wordsBox().value).toBe('Words of two');

    // Sent, so the first link starts over too.
    view.rerender(dialog(null));
    view.rerender(dialog('one'));
    await waitFor(() => expect(nameBox().value).toBe('Title of one'));
  });

  it('leaves the sound out when asked, for that link only', async () => {
    const onConfirm = vi.fn();
    const dialog = (url: string | null) => (
      <ImportDetailsDialog open={!!url} url={url} mediaKind="video" onCancel={() => {}} onConfirm={onConfirm} />
    );
    const view = render(dialog('one'));
    fireEvent.click(screen.getByLabelText('converter.keepSound'));
    fireEvent.click(screen.getByText('converter.reviewConfirm'));
    expect(onConfirm).toHaveBeenLastCalledWith(expect.objectContaining({ removeAudio: true }));
    view.rerender(dialog(null));
    view.rerender(dialog('two'));
    fireEvent.click(screen.getByText('converter.reviewConfirm'));
    expect(onConfirm).toHaveBeenLastCalledWith(expect.objectContaining({ removeAudio: false }));
  });

  it('posts as a music video when switched on, and starts on for a YouTube Music song', () => {
    const onConfirm = vi.fn();
    const dialog = (url: string | null) => (
      <ImportDetailsDialog open={!!url} url={url} mediaKind="video" onCancel={() => {}} onConfirm={onConfirm} />
    );
    const view = render(dialog('one'));
    fireEvent.click(screen.getByLabelText('converter.musicVideo'));
    fireEvent.click(screen.getByText('converter.reviewConfirm'));
    expect(onConfirm).toHaveBeenLastCalledWith(expect.objectContaining({ isMusic: true, mint: false }));
    view.rerender(dialog(null));
    view.rerender(dialog('https://music.youtube.com/watch?v=dQw4w9WgXcQ'));
    fireEvent.click(screen.getByText('converter.reviewConfirm'));
    expect(onConfirm).toHaveBeenLastCalledWith(expect.objectContaining({ isMusic: true, mint: false }));
  });

  it('keeps edits to a link that was closed without importing', async () => {
    const dialog = (url: string | null) => (
      <ImportDetailsDialog open={!!url} url={url} mediaKind="video" onCancel={() => {}} onConfirm={() => {}} />
    );
    const view = render(dialog('one'));
    await waitFor(() => expect(nameBox().value).toBe('Title of one'));
    fireEvent.change(nameBox(), { target: { value: 'Half done' } });
    view.rerender(dialog(null));
    view.rerender(dialog('one'));
    await waitFor(() => expect(nameBox().value).toBe('Half done'));
  });

  it('mints only the import it was switched on for', async () => {
    const onConfirm = vi.fn();
    const dialog = (url: string | null) => (
      <ImportDetailsDialog open={!!url} url={url} mediaKind="audio" onCancel={() => {}} onConfirm={onConfirm} />
    );
    const view = render(dialog('mint one'));
    await waitFor(() => expect(nameBox().value).toBe('Title of mint one'));
    fireEvent.click(screen.getByLabelText('postInfo.mintPost'));
    fireEvent.click(screen.getByText('converter.reviewConfirm'));
    expect(onConfirm.mock.lastCall?.[0].mint).toBe(true);

    view.rerender(dialog(null));
    view.rerender(dialog('mint two'));
    await waitFor(() => expect(nameBox().value).toBe('Title of mint two'));
    fireEvent.click(screen.getByText('converter.reviewConfirm'));
    expect(onConfirm.mock.lastCall?.[0].mint).toBe(false);
  });
});
