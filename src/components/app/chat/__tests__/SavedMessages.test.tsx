import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { SavedMessagesView } from '../SavedMessages';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('../SavedMessageLine', () => ({ SavedMessageLine: () => null }));
vi.mock('../SavedFolderPicker', () => ({ SavedFolderPickList: () => null }));
vi.mock('@/lib/api/dehub/saved-messages', () => ({
  MAX_SAVED_FOLDER_NAME: 64,
  useSavedFolders: () => ({ data: { folders: [{ id: 'notes', name: 'Notes' }] } }),
  useSavedMessages: () => ({ isSuccess: true }),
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
