import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const page = readFileSync(resolve(__dirname, '../pages/app/FeaturesPage.tsx'), 'utf8');
const tabs = page.slice(page.indexOf('<div ref={pageTabLayerRef}'), page.indexOf('{/* Category chips filter'));

describe('Build status tabs', () => {
  it('lets labels share compact widths while keeping each badge on the same line', () => {
    expect(tabs).toContain('min-w-0 flex-auto');
    expect(tabs).toContain('whitespace-nowrap');
    expect(tabs).toContain('max-[399px]:hidden');
    expect(tabs).toContain('<span className="truncate">{label}</span>');
    expect(tabs).toMatch(/<span className="shrink-0 [^"]+">\s*\{formatCount\(count\)\}/);
  });

  it('keeps each localized name and count associated with its selectable tab', () => {
    expect(tabs).toMatch(/features\.prompts.*count: remainingCount/);
    expect(tabs).toMatch(/features\.queued.*count: inProgressCount/);
    expect(tabs).toMatch(/features\.shipped.*count: shippedCount/);
    expect(tabs).toContain('aria-label={count > 0 ? `${label}, ${formatCount(count)}` : label}');
    expect(tabs).toContain('aria-selected={activeTab === key}');
    expect(tabs).toContain('openTab(key)');
  });
});
