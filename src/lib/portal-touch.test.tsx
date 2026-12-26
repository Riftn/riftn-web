import { useState } from 'react';
import { createPortal } from 'react-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SwipeableRow } from '@/components/ui/swipeable-row';
import { touchedHere } from './portal-touch';

const swipe = (el: Element, from: number, to: number) => {
  fireEvent.touchStart(el, { touches: [{ clientX: from, clientY: 40 }] });
  fireEvent.touchMove(el, { touches: [{ clientX: to, clientY: 40 }] });
  fireEvent.touchEnd(el);
};

function Page() {
  const [turned, setTurned] = useState(0);
  return (
    <div data-testid="page" data-turned={turned}
      onTouchStart={event => { if (touchedHere(event)) setTurned(n => n + 1); }}
      onWheel={event => { if (touchedHere(event)) setTurned(n => n + 1); }}>
      <button>Post</button>
      {createPortal(<div role="dialog"><button>Gift</button></div>, document.body)}
    </div>
  );
}

describe('a drawer opened from the page keeps its own swipes', () => {
  it('does not hand a touch or trackpad swipe on the drawer to the page behind', () => {
    render(<Page />);
    swipe(screen.getByText('Gift'), 300, 60);
    fireEvent.wheel(screen.getByText('Gift'), { deltaX: 120 });
    expect(screen.getByTestId('page').dataset.turned).toBe('0');
    swipe(screen.getByText('Post'), 300, 60);
    expect(screen.getByTestId('page').dataset.turned).toBe('1');
  });

  it('leaves a list row shut while a drawer opened from it is swiped', () => {
    const { container } = render(
      <SwipeableRow actions={[{ key: 'delete', label: 'Delete', icon: null, onSelect: () => {} }]}>
        <span>Row</span>
        {createPortal(<button>Gift</button>, document.body)}
      </SwipeableRow>,
    );
    const track = container.querySelector<HTMLElement>('[data-swipe-actions]')!.parentElement!;
    swipe(screen.getByText('Gift'), 300, 60);
    expect(track.style.transform).not.toContain('-');
    swipe(screen.getByText('Row'), 300, 60);
    expect(track.style.transform).toContain('-');
  });
});
