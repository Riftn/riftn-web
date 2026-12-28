import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { SavedMessagesView } from '../SavedMessages';

const { saved } = vi.hoisted(() => ({ saved: { isSuccess: true } as Record<string, unknown> }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/components/app/war/WarHudIcon', () => ({ ThemedIcon: () => null }));
vi.mock('../SavedMessageLine', () => ({ useSavedGist: () => ({ text: '' }), SavedMessageLine: ({ item }: { item: { messageId: string } }) => <p>{item.messageId}</p> }));
vi.mock('../SavedFolderPicker', () => ({ SavedFolderPickList: () => null }));
vi.mock('@/lib/api/dehub/saved-messages', () => ({
  MAX_SAVED_FOLDER_NAME: 64,
  useSavedFolders: () => ({ data: { folders: [{ id: 'notes', name: 'Notes' }] } }),
  useSavedMessages: () => saved,
}));

function openSaved() {
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <SavedMessagesView address="example" chats={[]} onBack={vi.fn()} initialText="Draft" />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

it('keeps the folder heading visible and the rename field outside the header', async () => {
  openSaved();
  fireEvent.click(screen.getByText('Notes'));
  fireEvent.keyDown(screen.getByRole('button', { name: 'savedFolders.options' }), { key: 'Enter' });
  fireEvent.click(await screen.findByText('savedFolders.rename'));
  const input = screen.getByPlaceholderText('savedFolders.folderName');
  expect(input).toHaveValue('Notes');
  expect(input.closest('[data-chat-header]')).toBeNull();
  expect(screen.getByRole('heading', { name: 'Notes' })).toBeVisible();
  fireEvent.keyDown(input, { key: 'Escape' });
  expect(input).not.toBeInTheDocument();
});

it('temporarily replaces the composer with the create form and preserves the draft', () => {
  openSaved();
  fireEvent.click(screen.getByText('savedFolders.newFolder'));
  expect(screen.queryByDisplayValue('Draft')).toBeNull();
  expect(screen.getByText('savedFolders.create')).toBeDisabled();
  fireEvent.click(screen.getByText('common.cancel'));
  expect(screen.getByDisplayValue('Draft')).toBeVisible();
});

afterEach(() => { delete saved.data; localStorage.clear(); });

it('folds a name and the pinned messages away, and remembers it', () => {
  const at = '665f00000000000000000000';
  saved.data = { pages: [{ next: null, pinned: [{ conversationId: 'c1', messageId: `${at}p` }], items: [{ conversationId: 'c1', messageId: `${at}a` }, { self: true, conversationId: 's', messageId: `${at}b` }] }] };
  const open = () => render(
    <MemoryRouter><QueryClientProvider client={new QueryClient()}>
      <SavedMessagesView address="example" chats={[{ id: 'c1', name: 'Jules' }]} onBack={vi.fn()} />
    </QueryClientProvider></MemoryRouter>,
  );
  const first = open();
  fireEvent.click(screen.getByRole('button', { name: /Jules/ }));
  fireEvent.click(screen.getByRole('button', { name: /savedFolders.pinnedMessages/ }));
  expect(screen.queryByText(`${at}a`)).toBeNull();
  expect(screen.queryByText(`${at}p`)).toBeNull();
  expect(screen.getByText(`${at}b`)).toBeVisible();
  first.unmount();
  open();
  expect(screen.getByRole('button', { name: /Jules/ })).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(screen.getByRole('button', { name: /Jules/ }));
  expect(screen.getByText(`${at}a`)).toBeVisible();
});
