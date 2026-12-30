/**
 * Where the app's code files are.
 *
 * A file that names another one by its full name (`Home-x7k2.js`) changes
 * whenever that one does, and so does every file that names it in turn: a
 * small change gave most of the app new names, and everybody downloaded all of
 * it again. So the files name each other without the changing part
 * (`Home.js`), and this list, inside the page, has the full names
 * (src/build/steady-names.ts).
 *
 * The browser reads the list as an import map. It only takes one from before
 * the first piece of code is asked for, and the list stands near the end of
 * the page, where it holds no picture up. Until then everything that wants
 * code waits for `__codeReady`.
 */
export interface CodeWindow {
  /** Resolves once the names are here: true when the browser can use them itself. */
  __codeReady?: Promise<boolean>;
  /** The address of a code file or stylesheet, from either of its names. */
  __codeUrl?: (name: string) => string;
  /** Called with the list, by the script the build puts near the end of the page. `hashes`: one per name, all of one length. */
  __codeNames?: (scripts: string, styles: string, hashes: string, id: string) => void;
  /** Takes the files the page wants early (index.html, vite.config.ts). */
  __queueCode?: (files: DocumentFragment) => void;
}

/** When this browser last turned the list down. */
const REFUSED = 'riftn.codeByName';
const REFUSED_FOR = 30 * 86_400_000;

/**
 * Browsers from before 2023 don't know import maps. They get the files from a
 * folder where the short names are real addresses (codeByName in
 * CLOUDFLARE_WORKER_SEO.js). So does a page whose start failed twice
 * (src/build/entry-recovery.ts), and a browser that turned the list down.
 */
function knowsImportMaps(): boolean {
  if (!HTMLScriptElement.supports?.('importmap')) return false;
  try {
    const [tries, at] = (sessionStorage.getItem('entry-retry') || '').split(':');
    return !(+tries >= 2 && Date.now() - +at < 120_000) && !(Date.now() - +(localStorage.getItem(REFUSED) || 0) < REFUSED_FOR);
  } catch {
    return true;
  }
}

/**
 * Browsers from before 2025 take no list once any module has started, and a
 * browser extension may have put one in the page before ours. No code file can
 * find the next one then, so the page starts over without the list.
 */
function startOver(): void {
  try {
    localStorage.setItem(REFUSED, String(Date.now()));
  } catch {
    return; // It would come back to the same thing: entry-recovery.ts takes it from here.
  }
  location.reload();
}

/**
 * After the frame that is due, so the first posts are on the screen before it:
 * working the list out keeps a slow phone busy for 60 ms.
 */
function afterFrame(run: () => void): void {
  let ran = false;
  const once = () => {
    if (ran) return;
    ran = true;
    run();
  };
  requestAnimationFrame(() => setTimeout(once));
  setTimeout(once, 300); // No frames come while the page is out of sight.
}

export function waitForNames(w: CodeWindow): void {
  let here: (mapped: boolean) => void;
  const ready = w.__codeReady = new Promise(resolve => { here = resolve; });

  // Whatever is asked for before the list is here goes on once it is, by the
  // first posts' queue if there is one by then (src/boot/first-posts.ts). An
  // older browser runs the files from other addresses than the ones asked for.
  const early = w.__queueCode = files => {
    void ready.then(() => {
      if (w.__queueCode) w.__queueCode(files);
      else document.head.append(files);
    });
  };
  void ready.then(mapped => {
    if (w.__queueCode === early) w.__queueCode = mapped ? undefined : () => {};
  });

  w.__codeNames = (scripts, styles, hashes, id) => afterFrame(() => {
    const mapped = knowsImportMaps();
    const full: Record<string, string> = {};
    const short: Record<string, string> = {};
    const imports: Record<string, string> = {};
    const js = scripts.split(',');
    const css = styles.split(',');
    const size = hashes.length / (js.length + css.length);
    // Import maps need short-to-full names. Only the fallback loader looks
    // up scripts in reverse. Stylesheets use full names in both cases.
    for (let i = 0; i < js.length; i++) {
      const key = js[i] + '.js';
      const file = js[i] + '-' + hashes.slice(i * size, (i + 1) * size) + '.js';
      if (mapped) {
        full[key] = file;
        imports['/assets/' + key] = '/assets/' + file;
      } else {
        short[file] = key;
      }
    }
    for (let i = 0; i < css.length; i++) {
      const offset = (js.length + i) * size;
      full[css[i] + '.css'] = css[i] + '-' + hashes.slice(offset, offset + size) + '.css';
    }
    w.__codeUrl = name => {
      const file = name.replace(/^assets\//, '');
      return mapped || file.endsWith('.css') ? `/assets/${full[file] ?? file}` : `/assets/by-name/${id}/${short[file] ?? file}`;
    };
    if (mapped) {
      const map = document.createElement('script');
      map.type = 'importmap';
      map.textContent = JSON.stringify({ imports });
      map.onerror = startOver;
      document.head.append(map);
    }
    here(mapped);
  });
}
