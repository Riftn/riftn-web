import { expect, it } from 'vitest';
import { themeColours } from '../build/first-frame-looks';

it("copies each theme's own colours, with the screen they are for", () => {
  const css = [
    'html{--tint-accent:grey}',
    'html[data-theme=winter]{--tint-accent:blue}',
    '@media (min-width:0){html[data-theme="hazy"]{--tint-accent:purple;color:red}}',
    '@media (max-width:767px){@media (min-width:0){html[data-theme=horror]{--nav-glass-base:var(--blood)}}}',
    'html[data-theme][data-theme][data-theme=horror]{--tint-mix:black}',
    'html[data-theme=horror]{--blood:#a00!important;--unused:1}',
    'html[data-theme=horror] .card{--tint-accent:red}',
    'html:is([data-theme=hazy],[data-theme=horror]){--tint-accent:red}',
  ].join('');
  expect(themeColours(css)).toBe([
    'html[data-theme="hazy"]{--tint-accent:purple}',
    '@media (max-width:767px){html[data-theme=horror]{--nav-glass-base:var(--blood)}}',
    'html[data-theme][data-theme][data-theme=horror]{--tint-mix:black}',
    'html[data-theme=horror]{--blood:#a00!important}',
  ].join(''));
});
