import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(path, 'utf8');
const css = read('src/styles/solid-page-tops.css');
/** How many ids a rule counts for: the sheets it has to beat stack `:not(#_)`. */
const weight = (rule: string) => rule.split(':not(#_)').length - 1;
const rule = (end: string) => css.split('}').find((block) => block.includes(end)) ?? '';

describe('sticky page tops in Legacy dark and light', () => {
  it('keeps page layout decisions independent of the Legacy tone across the client', () => {
    const files = readdirSync('src', { recursive: true })
      .map((name) => name.replaceAll('\\', '/'))
      .filter((name) => /\.(?:[jt]sx?|css)$/.test(name) && !/(?:^|\/)(?:test|__tests__)\//.test(name) && !/\.(test|spec)\./.test(name));
    const exceptions: string[] = [];
    for (const file of files) {
      const source = read('src/' + file);
      if (file.endsWith('.css')) {
        // Tone-specific paint (including the dark rim) is fine. Geometry is shared.
        for (const block of source.replace(/\/\*[\s\S]*?\*\//g, '').split('}')) {
          const [selector, body] = block.split('{').slice(-2);
          if (!body || /::(?:before|after)\s*$/.test(selector)) continue;
          if (/\[data-theme=['"]system['"]\]\[data-system-tone=['"]light['"]\]/.test(selector)) continue;
          if (/:not\(\[data-system-tone=['"]light['"]\]/.test(selector)
            && /data-kit-(?:island|pill)|data-feed-nav-outer|data-requests-page|data-profile-tabs|\.page-bones/.test(selector)
            && /(?:padding|margin|display|height|flex|gap|border-radius|box-shadow)\b/.test(body)) {
            exceptions.push(file + ' ' + selector.trim());
          }
        }
      } else if (/\b(?:const|let)\s+(?:pill|phonePill|boxed|openPage|flatHeader|showPill|showTabs)\s*=[^;]*?(?:SYSTEM_LIGHT|['"]system-light['"])/.test(source)) {
        exceptions.push(file);
      }
    }
    expect(files).toContain('pages/app/AppsPage.tsx');
    expect(files).toContain('styles/legacy-open.css');
    expect(exceptions).toEqual([]);
  });

  it('loads after the sheets that make the tops see-through', () => {
    const main = read('src/main.tsx');
    for (const sheet of ['index.css', 'styles/system-light.css', 'styles/legacy-open.css']) {
      expect(main.indexOf('styles/solid-page-tops.css')).toBeGreaterThan(main.indexOf(sheet));
    }
  });

  it('fills the wrapper and reserves the grey pill for the feed', () => {
    expect(css).toMatch(/--page-top: #000;/);
    expect(css).toMatch(/--page-top: #fff;/);
    expect(css).toMatch(/--page-top-pill: #f4f4f7;/);
    expect(css).not.toMatch(/rgba|\/ ?\./);
    expect(rule('[data-feed-nav-outer]:not(')).toContain('background: var(--page-top) !important');
    const feed = rule('[data-feed-new-posts-chip]');
    expect(feed).toContain('background: var(--page-top-pill) !important');
    expect(feed).toContain('[data-feed-nav]:not([data-kit-pill], [data-profile-tabs] > *)');
    expect(feed).toContain('[data-feed-new-posts-chip]:not([data-kit-search-drawer])');
    expect(feed).not.toMatch(/data-kit-island|data-page-bento/);
  });

  it('keeps the light title, profile strip and search drawer on the same solid page', () => {
    const layout = read('src/styles/legacy-open.css');
    for (const selector of ['[data-kit-island]', '[data-kit-pill]', '[data-profile-tabs] > [data-feed-nav]', '[data-kit-search-drawer]']) {
      const body = layout.split(`& ${selector} {`)[1]?.split('}')[0];
      expect(body).toContain('background: var(--lo-page) !important');
      expect(body).toContain('box-shadow: none !important');
    }
    const apps = read('src/pages/app/AppsPage.tsx');
    expect(apps).toContain("const pill = phone || theme !== 'system';");
    const system = read('src/styles/system-immersive.css');
    expect(system).toContain("html[data-theme='system'] [data-requests-page] [data-feed-swallow-driver] { padding-inline: 16px;");
  });

  it('uses the flat page shapes from first paint through navigation', () => {
    expect(read('src/components/app/PageSkeletons.tsx')).toContain('data-feed-nav-outer data-profile-tabs');
    expect(read('src/styles/skeleton.css')).toContain(
      'html[data-theme="system"]:not([data-colourful]) .page-bones > i:is(.p, .s):not(.k) { background: transparent; box-shadow: none; }',
    );
    for (const path of ['src/boot/page-start.ts', 'src/components/app/PageSkeletons.tsx']) {
      expect(read(path)).toContain('data-feed-nav data-kit-pill');
    }
  });

  it('covers the standalone Guide toolbar and keeps search focus visible', () => {
    const guide = read('src/pages/GuidePage.tsx');
    expect(guide).toMatch(/data-feed-nav-outer data-guide-toolbar[^>]*>\s*<div data-page-bento/);
    expect(guide).toContain('data-guide-search-icon');
    const toolbar = read('src/styles/legacy-open.css').split('& [data-guide-toolbar] {')[1];
    expect(toolbar).toContain('& > [data-page-bento], & :is(input, button, kbd span)');
    expect(toolbar).toContain('& input:focus { box-shadow: inset 0 -2px currentColor !important; }');
  });

  it('outweighs the open-page sheet and leaves the other themes alone', () => {
    for (const end of ['[data-feed-nav-outer]:not(', '[data-feed-new-posts-chip]']) {
      expect(weight(rule(end))).toBeGreaterThan(12);
    }
    const selectors = css.match(/html\[[^\n]+/g) ?? [];
    expect(selectors.length).toBeGreaterThan(0);
    for (const selector of selectors) {
      expect(selector).toMatch(/^html\[data-theme='system'\]/);
      expect(selector).toContain(':not([data-colourful])');
    }
  });
});
