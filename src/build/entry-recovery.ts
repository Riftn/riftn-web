/**
 * What the page does when the app's own start file does not load.
 *
 * While a release goes out, some visitors get the new page a moment before its
 * files answer everywhere. Every later file already waits and reloads
 * (src/lib/lazy-with-retry.ts), but that code is inside the start file, so
 * losing the start file itself left a blank page until a manual reload.
 *
 * Waits until the file answers with code, then reloads. A file that keeps
 * answering "missing" is from a page that is out of date, so that reloads too.
 * No connection only waits. A lost part of the start file fails the same way
 * without being named, so each of the six tries waits twice as long as the last:
 * about a minute in all, the time a release takes to settle. From the third
 * try on, the page does without the browser's own list of names
 * (knowsImportMaps in src/boot/code-names.ts reads the count).
 *
 * Plain ES5 text: it runs inline, before any of the app's code.
 */
export const ENTRY_RECOVERY =
  'function entryLost(url,err){' +
  'if(!/dynamically imported module|importing a module script/i.test(String(err&&err.message)))return;' +
  'var k="entry-retry",n=0,miss=0;' +
  'try{var v=(sessionStorage.getItem(k)||"").split(":");if(Date.now()-v[1]<120000)n=+v[0]||0;}catch(x){return;}' +
  'if(n>=6)return;' +
  'function again(){try{sessionStorage.setItem(k,(n+1)+":"+Date.now());}catch(x){return;}location.reload();}' +
  'function probe(){fetch(url+"?chunk-probe="+Date.now(),{method:"HEAD",cache:"no-store"}).then(function(r){' +
  'if((r.ok&&!/html/.test(r.headers.get("content-type")||""))||++miss>=8)again();else setTimeout(probe,1500);' +
  '},function(){setTimeout(probe,1500);});}' +
  'setTimeout(probe,1000*Math.pow(2,n));}';
