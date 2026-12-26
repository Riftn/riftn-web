/**
 * Cuts a chapter into real pages.
 *
 * The browser lays the chapter out once, off screen, in columns the exact
 * size of a page. Reading back which column every paragraph starts and ends
 * in gives the page breaks, always on a line end, so a page can then be drawn
 * from its own few lines instead of the whole chapter.
 */

/** Characters [start, end) of one paragraph that sit on one page. */
export interface PageSlice { para: number; start: number; end: number }

export interface PageBox {
  /** Text column, in px. Height is a whole number of lines. */
  width: number;
  height: number;
  line: number;
  size: number;
  font: string;
  rtl: boolean;
  lang: string;
  /** Lines kept free at the top of the first page for the chapter heading. */
  openerLines: number;
}

export const PAGE_INDENT = '1.4em';
const GAP = 40;

export function paginate(paras: string[], box: PageBox): PageSlice[][] {
  if (!paras.length) return [[]];
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.dir = box.rtl ? 'rtl' : 'ltr';
  host.lang = box.lang;
  Object.assign(host.style, {
    position: 'fixed', top: '0', left: '0', visibility: 'hidden', pointerEvents: 'none', zIndex: '-1',
    width: `${box.width}px`, height: `${box.height}px`, columnWidth: `${box.width}px`, columnGap: `${GAP}px`, columnFill: 'auto',
    fontFamily: box.font, fontSize: `${box.size}px`, lineHeight: `${box.line}px`, orphans: '1', widows: '1',
    overflowWrap: 'anywhere', textAlign: 'start', letterSpacing: 'normal',
  } as Partial<CSSStyleDeclaration>);
  if (box.openerLines) {
    const head = document.createElement('div');
    head.style.height = `${box.openerLines * box.line}px`;
    host.appendChild(head);
  }
  const nodes = paras.map((text, i) => {
    const p = document.createElement('p');
    p.style.margin = '0';
    p.style.fontFamily = box.font;
    p.style.textIndent = i ? PAGE_INDENT : '0';
    p.textContent = text;
    host.appendChild(p);
    return p.firstChild as Text | null;
  });
  document.body.appendChild(host);
  try {
    const origin = host.getBoundingClientRect();
    const step = box.width + GAP;
    const range = document.createRange();
    const pageOf = (r: DOMRect) => Math.max(0, Math.floor((box.rtl ? origin.right - r.right + 1 : r.left - origin.left + 1) / step));
    const charPage = (node: Text, i: number) => {
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const rects = range.getClientRects();
      return rects.length ? pageOf(rects[rects.length - 1]) : -1;
    };
    /** Spaces that hang off a line end can have no box: use the next letter. */
    const pageAt = (node: Text, i: number) => {
      for (let k = i; k < node.length; k += 1) { const p = charPage(node, k); if (p >= 0) return p; }
      for (let k = i - 1; k >= 0; k -= 1) { const p = charPage(node, k); if (p >= 0) return p; }
      return 0;
    };
    const pages: PageSlice[][] = [];
    const put = (page: number, slice: PageSlice) => { while (pages.length <= page) pages.push([]); pages[page].push(slice); };
    nodes.forEach((node, para) => {
      if (!node || !node.length) return;
      const last = pageAt(node, node.length - 1);
      let start = 0;
      let page = pageAt(node, 0);
      while (page < last) {
        let lo = start;
        let hi = node.length - 1;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (pageAt(node, mid) > page) hi = mid; else lo = mid + 1;
        }
        if (lo <= start) break;
        put(page, { para, start, end: lo });
        start = lo;
        page = pageAt(node, lo);
      }
      put(Math.max(page, 0), { para, start, end: node.length });
    });
    return pages.length ? pages : [[]];
  } finally {
    host.remove();
  }
}

/** The page holding a character, for keeping your place when the type changes. */
export function pageOfAnchor(pages: PageSlice[][], para: number, at: number): number {
  for (let i = pages.length - 1; i >= 0; i -= 1) {
    const first = pages[i][0];
    if (first && (first.para < para || (first.para === para && first.start <= at))) return i;
  }
  return 0;
}

export function isRtlBook(lang: string): boolean {
  return /^(ar|he|fa|ur|yi|ps|sd|ckb)\b/i.test(lang);
}
