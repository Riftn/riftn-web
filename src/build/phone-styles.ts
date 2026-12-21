import { createHash } from 'node:crypto';
import { parse } from 'postcss';

// Keep selectors, nested at-rules and relative URLs intact. A namespace or
// import can affect a whole sheet, so leave those stylesheets in one piece.
export function phoneStyles(css: string) {
  if (css.length < 512 * 1024) return [];
  const { nodes } = parse(css);
  if (nodes.some(n => n.type === 'atrule' && /^(namespace|import|charset)$/i.test(n.name))) return [];
  const cuts = [0];
  for (const node of nodes) {
    const offset = node.source?.start?.offset;
    if (offset == null) return [];
    if (cuts.length < 3 && offset >= css.length * cuts.length / 3) cuts.push(offset);
  }
  if (cuts.length !== 3) return [];
  const parts = cuts.map((start, i) => css.slice(start, cuts[i + 1]));
  if (parts.some(part => part.length > css.length / 2)) return [];
  return parts.map((source, i) => {
    const hash = createHash('sha256').update(source).digest('hex').slice(0, 16);
    return { file: 'phone-shell-' + i + '-' + hash + '.css', source };
  });
}

// Inline in the existing critical style loader. The browser fetches in
// parallel, then attaches one sheet per task. Switch them on together so
// that no partial cascade is ever painted. Fall back to the original URL.
export function phoneStyleLoader(files: string[]) {
  if (!files.length) return '';
  return [
    'if(s.phoneWelcome==="on"&&!d.hidden&&!(navigator.connection&&navigator.connection.saveData)){',
    'var parts=' + JSON.stringify(files.map(file => '/assets/' + file)) + ';',
    'parts.forEach(function(url){var a=d.createElement("link");a.rel="preload";a.as="style";a.crossOrigin="";a.fetchPriority="low";a.href=url;d.head.appendChild(a);});',
    'window.__mainCss=function(){if(p)return p;',
    'var anchor=d.querySelector("style[data-critical]"),links=[];',
    'function attach(url,off){return new Promise(function(resolve,reject){',
    'var l=d.createElement("link");l.rel="stylesheet";l.crossOrigin="";l.href=url;l.setAttribute("data-main-css","");',
    'if(off)l.media="not all";l.onload=resolve;l.onerror=reject;links.push(l);',
    'if(anchor)anchor.insertAdjacentElement("afterend",l);else d.head.appendChild(l);anchor=l;});}',
    'var critical=anchor;',
    'p=parts.reduce(function(ready,url){return ready.then(function(){return new Promise(function(next){setTimeout(next,0);});}).then(function(){return attach(url,true);});},Promise.resolve())',
    '.then(function(){links.forEach(function(l){l.media="all";});},function(){links.forEach(function(l){l.remove();});anchor=critical;return attach(h,false).catch(function(){});});',
    'return p;};return;}',
  ].join('');
}
