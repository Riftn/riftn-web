/** Line and shape icons, drawn on a 24 grid, coloured by the text around them. */
const I = {
  // modes
  survival: '<path d="M12 1.5 21 6v7c0 5-4 8.4-9 9.8C7 21.400 3 18 3 13V6z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 5.500c2.800 2.300 3.600 4 1.800 6.300 2.700-.5 3.500 2.900 1 5.200H9.200c-2.700-2.500-1.600-4.600.3-6.200 1.500-1.300 2.700-2.700 2.500-5.300z" fill="currentColor"/>',
  strike: '<path d="M14.500 1 4 13.600h6.200L8.400 23 20 9.600h-6.900z" fill="currentColor"/>',
  hold: '<circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="5.600" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="2.200" fill="currentColor"/>',
  gungame: '<path d="M2 19h5v3H2zM9.500 13h5v9h-5zM17 7h5v15h-5z" fill="currentColor"/><path d="m3 13 6-6 3.500 3L20 2" fill="none" stroke="currentColor" stroke-width="1.700"/>',
  oneshot: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.600"/><path d="M12 0v8M12 16v8M0 12h8M16 12h8" stroke="currentColor" stroke-width="1.600"/><circle cx="12" cy="12" r="1.500" fill="currentColor"/>',
  // upgrades
  bolt: '<path d="M14.500 1 4 13.600h6.200L8.400 23 20 9.600h-6.900z" fill="currentColor"/>',
  fast: '<path d="m2 4 9 8-9 8zM12 4l9 8-9 8z" fill="currentColor"/>',
  heart: '<path d="M12 21.500C4 15.500 1.500 11.500 1.500 7.700 1.500 2.600 8.500.6 12 6c3.500-5.400 10.500-3.400 10.500 1.700 0 3.800-2.500 7.800-10.500 13.800z" fill="currentColor"/>',
  dash: '<path d="M11 5h11l-3 14H8z" fill="currentColor"/><path d="M1 8h6M0 12h6M-1 16h6" stroke="currentColor" stroke-width="1.800"/>',
  run: '<path d="M3 20 9 8l4 5 3-9 5 16" fill="none" stroke="currentColor" stroke-width="2.600"/>',
  orb: '<circle cx="12" cy="13" r="7.500" fill="currentColor"/><path d="M12 5.500V1h5" fill="none" stroke="currentColor" stroke-width="2"/>',
  leech: '<path d="M12 1c5 6.500 7.500 10 7.500 14a7.500 7.500 0 0 1-15 0C4.500 11 7 7.500 12 1z" fill="currentColor"/>',
  eye: '<path d="M1 12C5 5.500 19 5.500 23 12c-4 6.500-18 6.500-22 0z" fill="none" stroke="currentColor" stroke-width="1.900"/><circle cx="12" cy="12" r="3.600" fill="currentColor"/>',
  wire: '<path d="M1 12h5l3-9 5 18 3-9h6" fill="none" stroke="currentColor" stroke-width="2.200"/>',
};
export const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[name] ?? I.bolt}</svg>`;
