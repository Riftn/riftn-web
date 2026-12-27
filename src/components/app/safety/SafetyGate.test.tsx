import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const checkLink = vi.fn();
const checkFile = vi.fn();
vi.mock('@/lib/api/dehub/safety', () => ({ checkLink: (u: string) => checkLink(u), checkFile: (u: string, n: string) => checkFile(u, n), sendSafetyReport: vi.fn() }));
vi.mock('@/lib/api/dehub/post-stats', () => ({ reportPostEvent: vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true, openLoginModal: vi.fn() }) }));
vi.mock('@/components/app/files/MyFilesParts', () => ({
  FileBadge: () => null,
  FilesSheet: ({ title, children }: { title: string; children: React.ReactNode }) => <div role="dialog"><h2>{title}</h2>{children}</div>,
}));

import SafetyGate from './SafetyGate';
import { saveWithCare } from '@/lib/file-safety';

const answer = (state: string, reason: string | null = null) => ({ url: '', host: '', state, reason, trusted: false, download: false });

function page(href: string) {
  const inner = vi.fn((e: React.MouseEvent) => e.preventDefault());
  render(<><a href={href} onClick={inner}>go</a><SafetyGate /></>);
  return inner;
}

describe('SafetyGate', () => {
  beforeEach(() => { localStorage.clear(); checkLink.mockReset(); checkFile.mockReset(); });

  it('stops a tap on an unknown site before the page sees it, then lets it through', async () => {
    checkLink.mockResolvedValue(answer('ok'));
    const inner = page('https://shop.example/a');
    fireEvent.click(screen.getByText('go'));
    expect(inner).not.toHaveBeenCalled();
    expect(await screen.findByText("You're leaving Riftn")).toBeTruthy();
    expect(screen.getByText('https://shop.example/a')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Open site').getAttribute('href')).toBe('https://shop.example/a'));
  });

  it('gives no way through to a dangerous site', async () => {
    checkLink.mockResolvedValue(answer('danger', 'scam_list'));
    page('https://bad.example/');
    fireEvent.click(screen.getByText('go'));
    expect(await screen.findByText("Don't open this site")).toBeTruthy();
    expect(screen.queryByText('Open site')).toBeNull();
  });

  it('leaves known sites and our own pages to the page', () => {
    const inner = page('https://www.youtube.com/watch?v=1');
    fireEvent.click(screen.getByText('go'));
    expect(inner).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('saves a checked picture by itself, asks about a zip and refuses a virus', async () => {
    render(<SafetyGate />);
    const save = vi.fn();
    saveWithCare({ name: 'a.jpg', check: { state: 'clean', reason: null }, save });
    expect(save).toHaveBeenCalledTimes(1);

    checkFile.mockResolvedValue({ state: 'clean', reason: 'archive_program' });
    saveWithCare({ name: 'a.zip', url: 'https://cdn/a.zip', save });
    await screen.findByText('No virus found');
    expect(save).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText('Save file'));
    expect(save).toHaveBeenCalledTimes(2);

    saveWithCare({ name: 'b.zip', check: { state: 'blocked', reason: 'virus' }, save });
    await screen.findByText('This file is blocked');
    expect(screen.queryByText('Save file')).toBeNull();
    expect(save).toHaveBeenCalledTimes(2);
  });
});
