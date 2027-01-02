import { expect, it } from 'vitest';
import { avatarHeight, footing, ROOF } from './indoors';

it('places both terrace arrivals at roof height before testing visibility', () => {
  for (const x of [-17, 17]) {
    expect(avatarHeight(0, footing(x, -61.4), true, 0.016)).toBe(ROOF);
    expect(avatarHeight(ROOF, 0, true, 0.016)).toBe(0);
  }
  expect(avatarHeight(0, 0.5, true, 0.016)).toBeLessThan(0.5);
  expect(avatarHeight(0, 0.5, false, 0.016)).toBe(0.5);
});
