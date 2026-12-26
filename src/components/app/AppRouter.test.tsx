import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Link, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRouter } from './AppRouter';

let go: ReturnType<typeof useNavigate>;
function Place() {
  const { pathname, search } = useLocation();
  go = useNavigate();
  return (
    <>
      <output>{`${useNavigationType()} ${pathname}${search}`}</output>
      <Link to="/there">There</Link>
      <button onClick={() => { go('/a'); go('/b', { replace: true }); }}>Twice</button>
      <button onClick={() => go('/?tab=x')}>Tab</button>
      <button onClick={() => go(-1)}>Back</button>
    </>
  );
}
const shown = () => screen.getByRole('status').textContent;
const frame = () => act(() => { vi.advanceTimersByTime(40); });

describe('the router answers a tap before it draws the next page', () => {
  beforeEach(() => { vi.useFakeTimers(); window.history.replaceState(null, '', '/'); });
  afterEach(() => { vi.useRealTimers(); });

  it('changes the address with the tap and the page right after', () => {
    render(<AppRouter><Place /></AppRouter>);
    fireEvent.click(screen.getByText('There'));
    expect(window.location.pathname).toBe('/there');
    expect(shown()).toBe('POP /');
    frame();
    expect(shown()).toBe('PUSH /there');
  });

  it('shows the last page asked for when one tap asks for two', () => {
    render(<AppRouter><Place /></AppRouter>);
    fireEvent.click(screen.getByText('Twice'));
    expect(shown()).toBe('POP /');
    frame();
    expect(shown()).toBe('REPLACE /b');
  });

  it('shows a changed query, and anything that is not a tap, at once', () => {
    render(<AppRouter><Place /></AppRouter>);
    fireEvent.click(screen.getByText('Tab'));
    expect(shown()).toBe('PUSH /?tab=x');
    // The test's stand-in for a browser keeps the last event around; a real one does not.
    Object.defineProperty(window, 'event', { configurable: true, value: undefined });
    act(() => { void go('/later'); });
    expect(shown()).toBe('PUSH /later');
  });

  it('answers a back arrow first too', async () => {
    vi.useRealTimers();
    window.history.replaceState(null, '', '/before');
    window.history.pushState(null, '', '/now');
    render(<AppRouter><Place /></AppRouter>);
    const gone = new Promise((done) => window.addEventListener('popstate', () => done(shown()), { once: true }));
    fireEvent.click(screen.getByText('Back'));
    // The address has gone back, the page follows after the next frame.
    expect(await act(() => gone)).toBe('POP /now');
    await waitFor(() => expect(shown()).toBe('POP /before'));
  });

  it('shows the browser\'s own Back at once, also over a page that was still to come', () => {
    render(<AppRouter><Place /></AppRouter>);
    fireEvent.click(screen.getByText('There'));
    act(() => { window.history.replaceState(null, '', '/'); window.dispatchEvent(new PopStateEvent('popstate')); });
    expect(shown()).toBe('POP /');
    frame();
    expect(shown()).toBe('POP /');
  });
});
