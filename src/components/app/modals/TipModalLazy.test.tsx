import { render, screen } from '@testing-library/react';
import { useState } from 'react';
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext } from '@/contexts/AuthContext';
import { TipModalLazy } from './TipModalLazy';

vi.mock('./TipModal', () => ({ TipModal: ({ open }: { open: boolean }) => (open ? <p>tip sheet</p> : null) }));

type Auth = NonNullable<React.ContextType<typeof AuthContext>>;

function Post() {
  const [open, setOpen] = useState(false);
  return <><button onClick={() => setOpen(true)}>Tip</button><TipModalLazy open={open} onOpenChange={setOpen} creatorAddress="0xaa" creatorName="angela" /></>;
}

const page = (auth: Partial<Auth>) => <AuthContext.Provider value={auth as Auth}><Post /></AuthContext.Provider>;

describe('TipModalLazy', () => {
  it('asks somebody signed out to log in first, then opens the tip', async () => {
    const openLoginModal = vi.fn();
    const view = render(page({ walletAddress: null, isLoading: false, openLoginModal }));
    act(() => screen.getByText('Tip').click());
    expect(openLoginModal).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('tip sheet')).toBeNull();
    view.rerender(page({ walletAddress: '0xbb', isLoading: false, openLoginModal }));
    act(() => openLoginModal.mock.calls[0][0].then());
    expect(await screen.findByText('tip sheet')).toBeTruthy();
    expect(openLoginModal).toHaveBeenCalledTimes(1);
  });

  it('opens straight away for somebody signed in', async () => {
    const openLoginModal = vi.fn();
    render(page({ walletAddress: '0xbb', isLoading: false, openLoginModal }));
    act(() => screen.getByText('Tip').click());
    expect(await screen.findByText('tip sheet')).toBeTruthy();
    expect(openLoginModal).not.toHaveBeenCalled();
  });
});
