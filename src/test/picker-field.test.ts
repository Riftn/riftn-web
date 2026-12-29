import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const css = readFileSync('src/styles/picker-field.css', 'utf8');

it('draws a list picker and a date picker like the text box beside them', () => {
  expect(css).toContain(':is([data-select-trigger], [data-picker-field])');
  expect(css).toContain('background: var(--field-fill) !important');
  expect(css).toContain('[data-on-media] *');
  expect(readFileSync('src/main.tsx', 'utf8')).toContain('./styles/picker-field.css');
  for (const file of ['CreateEventDrawer', 'EditEventDrawer']) {
    expect(readFileSync(`src/components/app/events/${file}.tsx`, 'utf8').split('data-picker-field').length).toBe(3);
  }
});

it('draws one main button on all four plain themes', () => {
  const main = readFileSync('src/styles/main-button.css', 'utf8');
  expect(main).toContain("html:is([data-theme='system'], [data-theme='minimal'], [data-theme='light'])");
  expect(main).not.toMatch(/data-theme='(winter|hazy|osaka|jungle|war|glass|cosmic|swarms|lavalamp|island|hacker|horror)'/);
});
