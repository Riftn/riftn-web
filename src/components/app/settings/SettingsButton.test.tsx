import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { SettingsButton } from './SettingsRow';

it('hands its ref on, so a menu opened from it has a place to appear', () => {
  const ref = createRef<HTMLButtonElement>();
  render(<SettingsButton ref={ref}>Add field</SettingsButton>);
  expect(ref.current).toBe(screen.getByRole('button', { name: 'Add field' }));
});
