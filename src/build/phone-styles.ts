import { createHash } from 'node:crypto';
import { parse } from 'postcss';

// Keep selectors, nested at-rules and relative URLs intact. A namespace or
// import can affect a whole sheet, so leave those stylesheets in one piece.
export function phoneStyles(css: string): { file: string; source: string }[] {
  if (css.length < 512 * 1024) return [];
  const { nodes } = parse(css);
  if (nodes.some(n => n.type === 'atrule' && /^(namespace|import|charset)$/i.test(n.name))) return [];
  const count = 5;
  const cuts = [0];
  for (const node of nodes) {
    const offset = node.source?.start?.offset;
    if (offset == null) return [];
    if (cuts.length < count && offset >= css.length * cuts.length / count) cuts.push(offset);
  }
  if (cuts.length !== count) return [];
  const parts = cuts.map((start, i) => css.slice(start, cuts[i + 1]));
  if (parts.some(part => part.length > css.length / 2)) return [];
  return parts.map((source, i) => {
    const hash = createHash('sha256').update(source).digest('hex').slice(0, 16);
    return { file: 'phone-shell-' + i + '-' + hash + '.css', source };
  });
}

// Start the transfers with the app after the inline welcome has painted.
// Keep the full sheet as a disabled fallback in its original position.
// Vite checks for the stylesheet URL when a route imports the entry. Without
// the link, the route downloads and applies the entire cascade a second time.
// `files` holds the parts for each look; every part is marked with its look
// (`l.dataset.sheetLook`), see src/lib/theme-gated-styles.ts.
export function phoneStyleLoader(files: Record<string, string[]>) {
  const looks = Object.entries(files).filter(([, parts]) => parts.length);
  if (!looks.length) return '';
  return [
    'var parts=' + JSON.stringify(Object.fromEntries(looks)) + '[s.theme];',
    'if(parts&&s.phoneWelcome==="on"&&!d.hidden&&!(navigator.connection&&navigator.connection.saveData)){',
    'parts=parts.map(function(f){return "/assets/"+f;});',
    'window.__mainCss=function(prepare){if(p)return p;',
    'parts.forEach(function(url){var a=d.createElement("link");a.rel="preload";a.as="style";a.crossOrigin="";a.href=url;d.head.appendChild(a);});',
    'var anchor=d.querySelector("style[data-critical]"),links=[];',
    'function sheet(url){var l=d.createElement("link");l.rel="stylesheet";l.crossOrigin="";l.href=url;l.setAttribute("data-main-css","");return l;}',
    'function insert(l){if(anchor)anchor.insertAdjacentElement("afterend",l);else d.head.appendChild(l);anchor=l;}',
    'var fallback=sheet(h);fallback.setAttribute("disabled","");insert(fallback);',
    'function attach(url){return new Promise(function(resolve,reject){',
    'var l=sheet(url);l.media="not all";l.dataset.sheetLook=s.theme;l.onload=resolve;l.onerror=reject;links.push(l);insert(l);});}',
    'p=parts.reduce(function(ready,url){return ready.then(function(){return new Promise(function(next){setTimeout(next,0);});}).then(function(){return attach(url);});},Promise.resolve())',
    '.then(function(){return activate(links,prepare);},function(){links.forEach(function(l){l.remove();});',
    'return new Promise(function(done){fallback.onload=fallback.onerror=done;fallback.removeAttribute("disabled");});});',
    'return p;};return;}',
  ].join('');
}

// Always restore the normal cascade, including if early theme setup fails.
// The inlined first-frame rules are a copy of rules in these sheets, so once
// every sheet applies they only double the matching work of each restyle.
export const activateStyles = [
  'function retire(links){var c=document.querySelector("style[data-critical]");',
  'if(c&&links.length&&links.every(function(l){return l.sheet;}))c.media="not all";}',
  'function activate(links,prepare){',
  'function show(){links.forEach(function(l){l.media="all";});retire(links);}',
  'if(!prepare)return show();',
  'return Promise.resolve().then(function(){return prepare(links);}).then(show,show);}',
].join('');
