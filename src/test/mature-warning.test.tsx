import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useMatureGate } from '@/components/app/cards/MatureContentGate';
import { useMatureWarning } from '@/lib/mature-warning-pref';
import { useOpenedShorts } from '@/hooks/use-opened-shorts';

const state = vi.hoisted(() => ({ show: true }));
vi.mock('@/hooks/use-mature-content', () => ({ useMatureContent: () => ({ showMatureContent: state.show }) }));
afterEach(() => { localStorage.clear(); state.show = true; });

const screenState = () => renderHook(() => ({
  pref: useMatureWarning(),
  gate: useMatureGate('mature'),
  safe: useMatureGate('safe'),
  reel: useOpenedShorts(false),
}));

it('leaves mature posts open for people who allow them, until they ask for a warning', () => {
  const { result } = screenState();
  expect(result.current.gate.isGated).toBe(false);
  expect(result.current.reel.showMature).toBe(true);
  act(() => result.current.pref[1](true));
  expect(result.current.gate.isGated).toBe(true);
  expect(result.current.reel.showMature).toBe(false);
  expect(result.current.safe.isGated).toBe(false);
  act(() => result.current.gate.reveal());
  expect(result.current.gate.isGated).toBe(false);
});

it('never uncovers a post for someone who has not allowed mature content', () => {
  state.show = false;
  const { result } = screenState();
  expect(result.current.gate.isGated).toBe(true);
  expect(result.current.reel.showMature).toBe(false);
});
