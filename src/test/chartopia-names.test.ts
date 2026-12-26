import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const html = readFileSync(resolve(__dirname, '../../public/trenchstar-game/index.html'), 'utf8');

/** Every `x.innerHTML=…;` statement in the page, up to its closing semicolon. */
function htmlWrites() {
  const writes: string[] = [];
  for (const match of html.matchAll(/\.innerHTML\s*\+?=/g)) {
    let depth = 0;
    let quote = '';
    let end = match.index! + match[0].length;
    for (; end < html.length; end += 1) {
      const char = html[end];
      if (quote) {
        if (char === '\\') end += 1;
        else if (char === quote) quote = '';
      } else if (char === "'" || char === '"' || char === '`') quote = char;
      else if (char === '(' || char === '[' || char === '{') depth += 1;
      else if (char === ')' || char === ']' || char === '}') {
        if (depth === 0) break;
        depth -= 1;
      } else if (char === ';' && depth === 0) break;
    }
    writes.push(html.slice(match.index!, end));
  }
  return writes;
}

/** The code left once every escH(…) call and every quoted string is taken out. */
function unescapedPart(write: string) {
  let code = '';
  for (let i = 0; i < write.length; i += 1) {
    if (write.startsWith('escH(', i)) {
      let depth = 0;
      for (i += 4; i < write.length; i += 1) {
        if (write[i] === '(') depth += 1;
        if (write[i] === ')' && (depth -= 1) === 0) break;
      }
    } else code += write[i];
  }
  return code.replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g, "''");
}

describe('Chartopia names from the market', () => {
  const writes = htmlWrites();

  it('finds the places that build markup', () => {
    expect(writes.length).toBeGreaterThan(30);
    expect(writes.some((write) => write.includes('baseToken.symbol'))).toBe(true);
  });

  it('shows coin, chain, order and wallet text as plain text', () => {
    const outside = /\.(sym|symbol|asset|chainId|reason|orderId|executedQty|hash|label)\b|\bpreview\.chain\b|\br\.chain\b(?!===)|\+\s*(label|chLabel|hash)\b/;
    expect(writes.map(unescapedPart).filter((code) => outside.test(code))).toEqual([]);
  });

  it('turns markup in a name into text', () => {
    const source = html.match(/function escH\(s\)\{.*\}/)?.[0];
    const context: { escH?: (value: unknown) => string } = {};
    runInNewContext(source!, context);
    const box = document.createElement('div');
    box.innerHTML = `<b>${context.escH!('CAT<img src=x onerror="go()">')}</b>`;
    expect(box.querySelector('img')).toBeNull();
    expect(box.textContent).toBe('CAT<img src=x onerror="go()">');
    expect(context.escH!(undefined)).toBe('');
  });
});
