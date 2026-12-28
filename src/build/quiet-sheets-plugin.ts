import type { Plugin } from 'vite';

/**
 * Each sheet asks the page for its size every time it is drawn, open or not:
 * vaul passes the measurement as the first value of a state or ref that only
 * ever uses it once. On a phone each of those questions makes the browser
 * style and lay out the whole page on the spot, so one tap on a menu paid for
 * it several times. These sizes only matter to sheets with snap points.
 */
const CALMER: ReadonlyArray<readonly [string, string]> = [
  [`React__default.useState(typeof window !== 'undefined' ? {
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight
    } : undefined)`, `React__default.useState(typeof window !== 'undefined' ? {} : undefined)`],
  [`    React__default.useEffect(()=>{
        function onResize() {
            setWindowDimensions({`, `    React__default.useEffect(()=>{
        if (!snapPoints) return;
        function onResize() {
            setWindowDimensions({`],
  [`        window.addEventListener('resize', onResize);
        return ()=>window.removeEventListener('resize', onResize);
    }, []);
    const isLastSnapPoint`, `        window.addEventListener('resize', onResize);
        return ()=>window.removeEventListener('resize', onResize);
    }, [snapPoints]);
    const isLastSnapPoint`],
  [`React__default.useMemo(()=>{
        const containerSize = container ?`, `React__default.useMemo(()=>{
        if (!snapPoints) return [];
        const containerSize = container ?`],
  ['React__default.useRef(((_drawerRef_current = drawerRef.current) == null ? void 0 : _drawerRef_current.getBoundingClientRect().height) || 0)', 'React__default.useRef(0)'],
  ['React__default.useRef(((_drawerRef_current1 = drawerRef.current) == null ? void 0 : _drawerRef_current1.getBoundingClientRect().width) || 0)', 'React__default.useRef(0)'],
];

/** vaul without the questions, or null when it no longer reads as expected. */
export function quietSheets(code: string): string | null {
  let out = code;
  for (const [from, to] of CALMER) {
    if (out.split(from).length !== 2) return null;
    out = out.replace(from, () => to);
  }
  return out;
}

export function quietSheetsPlugin(): Plugin {
  return {
    name: 'riftn-quiet-sheets',
    apply: 'build',
    transform(code, id) {
      if (!/[\\/]vaul[\\/]dist[\\/]index\.mjs$/.test(id.split('?')[0])) return null;
      const quiet = quietSheets(code);
      if (!quiet) this.warn('vaul changed: every sheet measures the page again on each drawing (see quiet-sheets-plugin.ts)');
      return quiet ? { code: quiet, map: null } : null;
    },
  };
}
