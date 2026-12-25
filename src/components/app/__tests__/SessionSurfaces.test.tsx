import { lazy } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ActiveRadio, ActiveUpload, SignedInSession } from '../SessionSurfaces';

const session = vi.hoisted(() => ({ isAuthenticated: false, walletAddress: '', currentStation: false, job: false }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => session }));
vi.mock('@/hooks/use-radio-player', () => ({ useRadioPlayer: () => session }));
vi.mock('@/store/postProcessingStore', () => ({
  usePostProcessingStore: (select: (state: typeof session) => boolean) => select(session),
}));

it('leaves inactive imports untouched and mounts each surface when required', async () => {
  const load = vi.fn(async () => ({ default: () => <span>Loaded</span> }));
  const Prompt = lazy(load);
  const Radio = lazy(load);
  const Dock = lazy(load);
  const surfaces = () => (
    <>
      <SignedInSession><Prompt /></SignedInSession>
      <ActiveRadio><Radio /></ActiveRadio>
      <ActiveUpload><Dock /></ActiveUpload>
    </>
  );
  const view = render(surfaces());
  expect(load).not.toHaveBeenCalled();
  session.isAuthenticated = true;
  session.currentStation = true;
  view.rerender(surfaces());
  await screen.findByText('Loaded');
  expect(load).toHaveBeenCalledOnce();
  session.walletAddress = 'reader';
  session.job = true;
  view.rerender(surfaces());
  await waitFor(() => expect(screen.getAllByText('Loaded')).toHaveLength(3));
  expect(load).toHaveBeenCalledTimes(3);
  session.isAuthenticated = session.currentStation = session.job = false;
  view.rerender(surfaces());
  expect(screen.queryByText('Loaded')).toBeNull();
});
