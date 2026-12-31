import { expect, it } from 'vitest';
import { inlineStartupStyle } from '../lib/inline-startup-style';

const file = 'assets/startup-boundary-Cf_HWi5J.s5.css';
const link = '<link rel="stylesheet" crossorigin href="/' + file + '">';
const main = '<link rel="stylesheet" crossorigin href="/assets/index-test.s5.css">';

it('removes the separate blocking skeleton request without moving the main stylesheet', () => {
  const html = inlineStartupStyle('<head>' + link + main + '</head>', path => {
    expect(path).toBe(file);
    return ':root{--skeleton-fill:#ffffff26}';
  });
  expect(html).toBe('<head><style data-startup-boundary>:root{--skeleton-fill:#ffffff26}</style>' + main + '</head>');
});

it('keeps the original request when a stylesheet cannot be safely embedded', () => {
  for (const css of [undefined, '', 'x'.repeat(8193), '@import "base.css";', 'a{background:url(./a.png)}',
    'a{background:image-set("a.png" 1x)}', '/* </STYLE> */']) {
    expect(inlineStartupStyle(link, () => css)).toBe(link);
  }
});
