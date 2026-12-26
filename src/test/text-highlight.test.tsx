import { cleanup, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it } from 'vitest';
import { useTextHighlight } from '@/hooks/useTextHighlight';

let highlight: (term: string) => void;
function Page() {
  highlight = useTextHighlight().highlightText;
  return (
    <>
      <p id="odd">{'coin <img src=x onerror=alert(1)> talk'}</p>
      <p id="next">coin</p>
    </>
  );
}
afterEach(cleanup);

it('marks every match and leaves what people wrote as text', () => {
  render(<MemoryRouter><Page /></MemoryRouter>);
  highlight('COIN');
  expect(document.querySelector('img')).toBeNull();
  expect(document.querySelector('#odd')?.textContent).toBe('coin <img src=x onerror=alert(1)> talk');
  expect([...document.querySelectorAll('mark')].map((mark) => mark.textContent)).toEqual(['coin', 'coin']);
});
