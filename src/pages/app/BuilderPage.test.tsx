import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ model: '', setModel: vi.fn() }));
vi.mock('@/lib/builder/api', () => ({
  builderPricingApi: {
    pricing: async () => ({
      model: api.model,
      models: ['openai/gpt-x', 'anthropic/claude-sonnet-1', 'anthropic/claude-opus-1'].map((id) => ({ id, label: id, typicalMicros: 1000 })),
    }),
    setModel: api.setModel,
  },
  fetchBuilderShowcase: async () => [],
  formatMicrosUsd: (n: number) => `$${n}`,
}));
vi.mock('@/contexts/AuthContext', async () => ({ AuthContext: (await import('react')).createContext(null), useAuth: () => ({ isAuthenticated: true, openLoginModal: vi.fn() }) }));
vi.mock('@/components/builder/BuilderModelPicker', () => ({ BuilderModelPicker: () => null }));
vi.mock('@/components/SEOHead', () => ({ SEOHead: () => null, default: () => null }));

import BuilderPage from './BuilderPage';

let where: ReturnType<typeof useLocation>;
const Spy = () => { where = useLocation(); return null; };
const open = () => render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter initialEntries={['/builder']}><BuilderPage /><Spy /></MemoryRouter>
  </QueryClientProvider>,
);
const sendPrompt = () => {
  const box = screen.getAllByRole('textbox')[0] as HTMLTextAreaElement;
  fireEvent.change(box, { target: { value: 'A quiz' } });
  fireEvent.submit(box.closest('form')!);
  return box;
};

beforeEach(() => { api.setModel.mockReset().mockResolvedValue({}); localStorage.clear(); sessionStorage.clear(); });

it('builds with the saved model when no stop was tapped, and empties the box', async () => {
  api.model = 'openai/gpt-x';
  open();
  await screen.findByText(/per ?prompt/i);
  const box = sendPrompt();
  await waitFor(() => expect(where.pathname).toBe('/app/messages'));
  expect(where.state).toMatchObject({ autoSendBody: 'A quiz' });
  expect(api.setModel).not.toHaveBeenCalled();
  await waitFor(() => expect(box.value).toBe(''));
});

it('saves the tapped stop before sending', async () => {
  api.model = 'openai/gpt-x';
  open();
  await screen.findByText(/per ?prompt/i);
  fireEvent.click(screen.getAllByRole('radio')[2]);
  sendPrompt();
  await waitFor(() => expect(where.pathname).toBe('/app/messages'));
  expect(api.setModel).toHaveBeenCalledWith('anthropic/claude-opus-1');
});
