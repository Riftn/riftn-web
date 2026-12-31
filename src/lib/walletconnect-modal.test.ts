import { afterEach, describe, expect, it, vi } from 'vitest';
import { keepWalletConnectUsable } from './walletconnect-modal';

const heard = vi.fn();
const types = ['pointerdown', 'click', 'touchmove', 'focusin', 'focusout'];
let stop: (() => void) | null = null;

function page() {
  document.body.innerHTML = '<w3m-modal><button id="in">Rabby</button></w3m-modal><div id="sheet"><button id="out">Phantom</button></div>';
  types.forEach((type) => document.addEventListener(type, heard));
  stop = keepWalletConnectUsable();
}

afterEach(() => {
  stop?.();
  types.forEach((type) => document.removeEventListener(type, heard));
  heard.mockReset();
});

describe('keepWalletConnectUsable', () => {
  it('hides what happens in the WalletConnect pop-up from the sheet under it', () => {
    page();
    const inside = document.getElementById('in')!;
    types.forEach((type) => inside.dispatchEvent(new Event(type, { bubbles: true })));
    expect(heard).not.toHaveBeenCalled();
  });

  it('lets the focus leave the sheet for the pop-up', () => {
    page();
    document.getElementById('out')!.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: document.getElementById('in') }));
    expect(heard).not.toHaveBeenCalled();
  });

  it('leaves everything else alone, and all of it once the sheet has closed', () => {
    page();
    document.getElementById('out')!.click();
    expect(heard).toHaveBeenCalledTimes(1);
    stop?.();
    document.getElementById('in')!.click();
    expect(heard).toHaveBeenCalledTimes(2);
  });
});
