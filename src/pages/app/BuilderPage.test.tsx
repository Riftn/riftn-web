import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { expect, it } from 'vitest';
import BuilderPage from './BuilderPage';
import GameStudioPage from './GameStudioPage';

function Destination() {
  const { pathname, search } = useLocation();
  return <output>{pathname}{search}</output>;
}

it.each(['/builder', '/builder/games', '/builder?topup=1'])('opens the Build prompt from %s', async path => {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/builder" element={<BuilderPage />} />
        <Route path="/builder/games" element={<GameStudioPage />} />
        <Route path="/build" element={<Destination />} />
      </Routes>
    </MemoryRouter>
  );
  expect(await screen.findByText('/build?compose=request')).toBeTruthy();
});
