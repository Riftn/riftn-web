import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import X from '@/components/ui/cut-icons/close';

vi.mock('react-i18next', async (load) => ({
  ...(await load<typeof import('react-i18next')>()),
  useTranslation: () => ({ t: (_: string, o?: { defaultValue?: string }) => o?.defaultValue ?? _ }),
}));

const sheet = (body: React.ReactNode) => (
  <Drawer open><DrawerContent aria-describedby={undefined}><DrawerTitle>Edit listing</DrawerTitle>{body}</DrawerContent></Drawer>
);
const added = () => document.querySelectorAll('[data-drawer-auto-close]').length;

describe('the X every sheet has', () => {
  it('is added when the sheet has none', () => {
    render(sheet(<p>Body</p>));
    expect(added()).toBe(1);
  });
  it('is not doubled when the header draws its own', () => {
    render(sheet(<button type="button"><X /></button>));
    expect(added()).toBe(0);
  });
  it('stays when an X only removes something', async () => {
    const { rerender } = render(sheet(<p>Body</p>));
    rerender(sheet(<button type="button" aria-label="Remove image"><X data-item-x /></button>));
    await act(async () => { await Promise.resolve(); });
    expect(added()).toBe(1);
    expect(screen.getByLabelText('Remove image')).toBeTruthy();
  });
  it('does not take an X far below the header for the way out', () => {
    const real = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function () {
      return { top: this.matches('[data-cut-icon]') ? 400 : 0, height: 20 } as DOMRect;
    };
    try { render(sheet(<button type="button"><X /></button>)); } finally { Element.prototype.getBoundingClientRect = real; }
    expect(added()).toBe(1);
  });
});
