import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { mcpPlugin } from "@lovable.dev/mcp-js/stacks/supabase/vite";
import { execSync, execFileSync } from "child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { englishCoreFallbacks } from "./src/i18n/plural-fallback";
// @ts-expect-error plain .js module shared with the edge worker, no types
import { ROUTE_SEGMENTS, WORKER_ASSET_ROUTES } from "./src/lib/reserved-usernames.js";
import { PAGES_WITHOUT_HOME_PATTERN } from "./src/lib/home-code-route";
import { pageStartFiles, type PageStartFiles } from './src/build/page-code';
import { applicationGroup, POST_CARDS, sharedPartGroups, startNeeds } from "./src/build/feed-code-groups";
import { iconImportsPlugin } from "./src/build/icon-imports-plugin";
import { walletImportsPlugin, walletPartGroups } from "./src/build/wallet-imports-plugin";
import { quietSheetsPlugin } from "./src/build/quiet-sheets-plugin";
import { inlineStartupStyle } from "./src/lib/inline-startup-style";
import { activateStyles, phoneStyleLoader, phoneStyles } from "./src/build/phone-styles";
import { firstFrameLooks } from './src/build/first-frame-looks';
import { createHash } from "node:crypto";
import { stylesForLook, wrapColourfulRules } from "./src/build/look-styles";
import { compactBootHead } from "./src/build/boot-html";
import { firstPostsPlugin } from "./src/build/first-posts-plugin";
import { ENTRY_RECOVERY } from "./src/build/entry-recovery";
import { builtInWordsPlugin } from "./src/build/built-in-words-plugin";
import { sharedTranslationPlugin } from "./src/build/shared-translation-plugin";
import { releaseNote } from "./src/lib/release-note";
import { pageFileLists } from "./src/build/page-file-lists";
import { steadyNamesPlugin } from "./src/build/steady-names-plugin";

const fileLists = pageFileLists();

/**
 * Serve /war-game/* with `Access-Control-Allow-Origin: *` in dev and preview.
 *
 * Production gets this from public/_headers, which Cloudflare applies but which
 * Vite's own servers ignore entirely. Without it the game is broken locally in
 * a way that looks nothing like a CORS problem: it runs in a sandboxed iframe
 * with no allow-same-origin, so the frame has an opaque origin, and its
 * `<script type="module">` entry is fetched in CORS mode with `Origin: null`.
 * No matching header comes back, the browser drops the script with no error,
 * and all anyone sees is a black canvas.
 *
 * Keeping dev and production in step here matters more than usual, because the
 * failure is completely silent and cost several rounds of misdiagnosis.
 */
/**
 * Hands the boot script in index.html the list of first path segments that are
 * pages rather than people (src/lib/reserved-usernames.js, the same list the
 * edge worker uses). A one-segment path outside that list is a profile, so the
 * first frame of riftn.com/<name> can already be the profile's shape.
 */
function bootProfileRoutesPlugin() {
  const MARKER = '__BOOT_ROUTE_SEGMENTS__';
  return {
    name: 'boot-profile-routes',
    transformIndexHtml: {
      order: 'pre' as const,
      handler(html: string) {
        if (!html.includes(MARKER)) {
          console.warn('[boot-profile-routes] marker not found in index.html: profile links open on a clear screen again');
          return html;
        }
        return html.replace(MARKER, [...new Set([...ROUTE_SEGMENTS, ...WORKER_ASSET_ROUTES])].join('|'));
      },
    },
  };
}

function warGameCorsPlugin() {
  const cors = (req: any, res: any, next: any) => {
    if (req.url && req.url.startsWith("/war-game/")) {
      res.setHeader("Access-Control-Allow-Origin", "*");
    }
    next();
  };
  return {
    name: "war-game-cors",
    configureServer(server: any) {
      server.middlewares.use(cors);
    },
    configurePreviewServer(server: any) {
      server.middlewares.use(cors);
    },
  };
}

function blogManifestPlugin() {
  return {
    name: 'blog-manifest',
    buildStart() {
      try {
        execSync('node scripts/generate-blog-manifest.mjs', { stdio: 'inherit' });
      } catch (e) {
        console.warn('[blog-manifest] generation failed', e);
      }
      // The crawler copy of the standalone /guides/ pages, rendered from the
      // React components so the two cannot drift (see the script's header).
      try {
        execSync('node scripts/generate-guide-content.mjs', { stdio: 'inherit' });
      } catch (e) {
        console.warn('[guide-content] generation failed', e);
      }
      // The blog generator replaces guide and docs sitemap rows. Restore the
      // translated variants and reciprocal links before Vite copies public/.
      execSync('node scripts/build-seo-i18n.mjs', { stdio: 'inherit' });
    },
  };
}

/** Subject of the commit deploy tooling wraps a revision in; group 1 is the real sha. */
const DEPLOY_WRAPPER_SUBJECT = /^Check Riftn [\w-]+ revision ([0-9a-f]{7,40})\b/i;

/** `git ...` as a plain string, or '' if git isn't there / this isn't a checkout. */
function git(args: string[]): string {
  try {
    // execFileSync, not execSync: no shell means no `%s` mangling in the
    // --format arguments on Windows, where cmd.exe owns the percent sign.
    return execFileSync('git', args, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return '';
  }
}

/**
 * Identity of the build, as shown by the "new version available" toast.
 *
 * The legacy merge format writes a merge commit's SUBJECT as "Merge pull request #N from
 * owner/branch" and puts the PR *title* in the body — so the readable sentence
 * and the PR number live in different places, and the subject alone would
 * surface branch names to users. Squash merges do the opposite and put both in
 * the subject as "title (#N)". Both shapes are handled. A release that carries
 * several merges lists their titles in its body (see lib/release-note).
 *
 * Everything here degrades rather than throws. With no sha the toast disables
 * itself (see lib/version-check), which is the right failure: silence beats a
 * refresh prompt that can never be satisfied.
 */
function resolveBuildVersion() {
  // Cloudflare Workers Builds exports the sha; git covers local builds and any
  // CI that doesn't. The message always needs git — if only the env var is
  // available the toast still works, just without its one-line summary.
  const sha =
    process.env.WORKERS_CI_COMMIT_SHA ||
    process.env.CF_PAGES_COMMIT_SHA ||
    git(['rev-parse', 'HEAD']);
  let subject = git(['log', '-1', '--format=%s']);
  let body = git(['log', '-1', '--format=%b']);

  // Deploys can build from a wrapper commit ("Check Riftn web revision <sha>")
  // or from a checkout whose HEAD is not the commit being shipped. The toast
  // must describe the shipped commit, so read that commit's message instead.
  const wrapped = subject.match(DEPLOY_WRAPPER_SUBJECT);
  const head = git(['rev-parse', 'HEAD']);
  const target = (wrapped && wrapped[1]) || (sha && head && !head.startsWith(sha) ? sha : '');
  if (target) {
    const targetSubject = git(['log', '-1', '--format=%s', target]);
    if (targetSubject) {
      subject = targetSubject;
      body = git(['log', '-1', '--format=%b', target]);
    }
  }

  const merge = subject.match(/^Merge pull request #(\d+)/);
  // Merge commits: first line of the body is the PR title. Fall back to the
  // subject if a merge was made with an empty body.
  const headline = merge ? body.split('\n')[0].trim() : subject;

  // Newest merge this build carries. Riftn HQ marks work as live from it.
  const carried = git(['log', '-1', '--grep=^Riftn revision: [0-9a-f]', '--format=%b', target || 'HEAD']);
  const revision = carried.match(/^Riftn revision: ([0-9a-f]{40})\b/m)?.[1].slice(0, 12) ?? '';

  return {
    id: sha.slice(0, 8),
    revision,
    // Release labels, commit ids, branch names and code names never reach
    // readers: lib/release-note blanks them and the toast shows its generic line.
    note: releaseNote(headline, body),
    // The code lives in a private place, so a link there is a dead page for
    // readers. Empty hides the toast's "What changed" button.
    url: '',
  };
}

/** The database's address and public key, for the requests a page starts before the app is there. */
function publicDatabase() {
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key } = loadEnv('production', __dirname, 'VITE_SUPABASE_');
  return { url, key };
}

/**
 * Publishes the build identity two ways so a running tab can tell it has gone
 * stale: in index.html as `window.__BUILD_ID__`, and written to
 * dist/version.json for the client to poll.
 *
 * Only the ID goes in the page. The summary and link belong to whatever build is
 * live NOW, not to the one the user happens to be running, so they are read
 * from the fetched manifest instead.
 */
function buildVersionPlugin() {
  const version = resolveBuildVersion();
  return {
    name: 'build-version',
    config() {
      if (!version.id) {
        console.warn('[build-version] no commit sha resolved — the update toast stays off for this build');
      }
    },
    // In the page, not in the code: the two files that read it came to 200 KB,
    // and every release made everybody download them again for eight letters.
    transformIndexHtml: () => [{ tag: 'script', children: `window.__BUILD_ID__=${JSON.stringify(version.id)}`, injectTo: 'head' as const }],
    // writeBundle, not emitFile: dist/ is already on disk here, and this keeps
    // the plugin off Rollup's typed context (see scripts/check-entry-bundle.mjs
    // for the same post-build-on-disk approach).
    writeBundle(options: { dir?: string }) {
      const outDir = options.dir || path.resolve(__dirname, 'dist');
      writeFileSync(path.join(outDir, 'version.json'), JSON.stringify(version));
      console.log(`[build-version] ${version.id || '(none)'} — ${version.note || '(no message)'}`);
    },
  };
}


/**
 * riftn.com/tv on TV browsers is a single static page (public/tv-lite/
 * screen.html, served by the worker for TV user agents). It loads its two
 * helpers by plain <script> from /tv-lite/, so copy them there from the
 * installed packages rather than keeping vendored copies in the repo.
 */
function tvLiteAssetsPlugin() {
  return {
    name: 'tv-lite-assets',
    apply: 'build' as const,
    writeBundle(options: { dir?: string }) {
      const outDir = path.join(options.dir || path.resolve(__dirname, 'dist'), 'tv-lite');
      mkdirSync(outDir, { recursive: true });
      copyFileSync(path.resolve(__dirname, 'node_modules/hls.js/dist/hls.light.min.js'), path.join(outDir, 'hls.light.min.js'));
      copyFileSync(path.resolve(__dirname, 'node_modules/qrcode-generator/qrcode.js'), path.join(outDir, 'qrcode.js'));
    },
  };
}

// App still runs on every page. Fetch its static graph in parallel and keep
// the same eager bundle checks even though evaluation now has a task boundary.
function preloadApplicationPlugin() {
  return {
    name: 'preload-application',
    apply: 'build' as const,
    transformIndexHtml: {
      order: 'post' as const,
      handler(html: string, ctx: { bundle?: Record<string, any> }) {
        const bundle = ctx.bundle;
        if (!bundle) return html;
        const files = new Set<string>();
        const visit = (file: string) => {
          const chunk = bundle[file];
          if (files.has(file) || chunk?.type !== 'chunk') return;
          files.add(file);
          for (const dep of chunk.imports) visit(dep);
        };
        // A named Rolldown group can own App.tsx without a facade. Match
        // its source membership as well, just as the post-link hints do.
        const isApp = (id: string) => id.replace(/\\/g, '/').endsWith('src/App.tsx');
        for (const [file, chunk] of Object.entries(bundle)) {
          if (chunk.type !== 'chunk') continue;
          if (isApp(chunk.facadeModuleId ?? '') || chunk.moduleIds?.some(isApp)) visit(file);
        }
        if (!files.size) throw new Error('Missing application module in the startup graph');
        for (const tag of html.matchAll(/<(?:link|script)\b[^>]*>/g)) {
          if (!/\brel="modulepreload"|\btype="module"/.test(tag[0])) continue;
          const path = tag[0].match(/\b(?:href|src)="\/([^"]+)"/);
          if (path) files.delete(path[1]);
        }
        const hints = [...files].map(file => `<link rel="modulepreload" crossorigin href="/${file}">`).join('');
        console.log(`[preload-application] ${files.size} additional eager modules`);
        return html.replace('</head>', hints + '</head>');
      },
    },
  };
}

// WalletProviders wraps the tree. Fetch its graph alongside the entry at
// low priority so it yields bandwidth to the entry and LCP media.
function preloadWalletChunkPlugin() {
  return {
    name: 'preload-wallet-chunk',
    apply: 'build' as const,
    transformIndexHtml: {
      order: 'post' as const,
      handler(html: string, ctx: { bundle?: Record<string, any> }) {
        const bundle = ctx.bundle;
        if (!bundle) return html;
        const seen = new Set<string>();
        const collect = (fileName: string) => {
          if (seen.has(fileName)) return;
          seen.add(fileName);
          const chunk = bundle[fileName];
          if (chunk && chunk.type === 'chunk') {
            for (const imp of chunk.imports as string[]) collect(imp);
          }
        };
        for (const [fileName, chunk] of Object.entries(bundle)) {
          const isProvider = (id: string) => id.replace(/\\/g, '/').endsWith('/components/app/WalletProviders.tsx');
          if (chunk.type === 'chunk' && (isProvider(chunk.facadeModuleId ?? '') || chunk.moduleIds?.some(isProvider))) {
            collect(fileName);
          }
        }
        if (seen.size === 0) {
          throw new Error('Missing WalletProviders in the startup graph');
        }

        // One part of this graph is worth fetching ahead for nobody: RainbowKit’s
        // connect-modal UI. `WalletButton.Custom` in LoginModal is RainbowKit’s only
        // consumer in the whole of src — there is no useConnectModal, ConnectButton
        // or useAccountModal anywhere — so the modal itself never opens, yet Rollup
        // merges its shared UI into whichever chunk the graph reaches first. That is
        // the en_US locale entry, which builds at 266 KB against 37-65 KB for every
        // other locale. The difference is the modal. Dropping the link costs one
        // fetch on the first sign-in and saves every visitor 266 KB of boot
        // bandwidth.
        //
        // Matched on the emitted filename, which is the one part of this observable
        // from outside the build: RainbowKit names its locale chunks after the
        // locale, and only the trailing hash moves on an upgrade
        // (en_US-Y4ZOVFV4-<vite hash>). Nothing in src builds to a chunk named for
        // a locale, so the pattern is ours alone.
        //
        // #413 matched on chunk.modules instead — every module in the chunk having
        // come from RainbowKit — and skipped nothing at all on the real build, which
        // is only visible in a Cloudflare build log nobody here can read. A rule
        // that can be checked against the deployed HTML is worth more than a
        // tidier one that cannot.
        const LOCALE_CHUNK = /^assets\/[a-z]{2}_[A-Za-z0-9]{2,4}-/;
        const RAINBOWKIT_UI_MIN_BYTES = 100 * 1024;
        const isRainbowKitUiChunk = (fileName: string) => {
          if (!LOCALE_CHUNK.test(fileName)) return false;
          const chunk = bundle[fileName];
          if (!chunk || chunk.type !== 'chunk') return false;
          // Size floor so a genuinely small locale chunk keeps its prefetch — it is
          // the merged modal UI that makes this one 266 KB, not the strings.
          return (chunk.code?.length ?? 0) >= RAINBOWKIT_UI_MIN_BYTES;
        };

        const skipped = [...seen].filter(isRainbowKitUiChunk);
        for (const f of skipped) seen.delete(f);
        if (skipped.length === 0) {
          // Not fatal — the day the barrel import in lib/wagmi.ts stops dragging the
          // modal in, this correctly matches nothing. Worth saying out loud either
          // way, so a silent return of the 266 KB is visible in the build log.
          console.warn('[preload-wallet-chunk] no RainbowKit UI chunk matched — check whether the connect-modal UI is being prefetched again');
        }
        // Shared dependencies already have Vite's normal-priority preload.
        // The entry gets its preload from startEntryAfterFirstPaintPlugin.
        // Keep those hints and add only the wallet graph's missing files.
        const alreadyRequested = new Set<string>();
        for (const tag of html.matchAll(/<(?:link|script)\b[^>]*>/g)) {
          if (!/\brel="modulepreload"|\btype="module"/.test(tag[0])) continue;
          const asset = tag[0].match(/\b(?:href|src)="\/([^"]+)"/);
          if (asset) alreadyRequested.add(asset[1]);
        }
        const duplicates = [...seen].filter(f => alreadyRequested.has(f));
        for (const f of duplicates) seen.delete(f);

        // data-prefetch-only: tells scripts/check-entry-bundle.mjs these are
        // fetch-ahead hints, NOT eagerly-executed modules — the wallet code
        // still only runs when the React.lazy boundary resolves.
        const links = [...seen]
          .map((f) => `<link rel="modulepreload" data-prefetch-only fetchpriority="low" crossorigin href="/${f}">`)
          .join('\n    ');
        console.log(
          `[preload-wallet-chunk] injected ${seen.size} modulepreload links` +
            `, kept ${duplicates.length} existing startup hints` +
            (skipped.length ? `, skipped ${skipped.length} RainbowKit UI chunk(s): ${skipped.join(', ')}` : ''),
        );
        return html.replace('</head>', `  ${links}\n  </head>`);
      },
    },
  };
}

/**
 * A post link needs three sets of code before its post is on screen: the app,
 * the post page, and for a live the player and its chat. Each used to be asked
 * for only once the one before it had arrived and run, so they came down one
 * after another: the post page ~0.8 s after the app, the player after that.
 *
 * This hands the first inline script of index.html the file lists, so on a
 * post link it can ask for the post page at once, and for the player the
 * moment the post's own answer says it is a live. The lists replace the
 * "__POST_LINK_CODE__" marker in that script:
 *
 *   r  the post page and everything it imports
 *   l  the live player and live chat, less what the post page already has
 *   a  the article's page, the same way
 *
 * Nothing here is executed early, and nothing is fetched that the page would
 * not fetch anyway a moment later.
 */
function postLinkCodePlugin() {
  const MARKER = '"__POST_LINK_CODE__"';
  const CHAT_MARKER = '"__CHAT_LINK_CODE__"';
  const APP_LAYOUT_MARKER = '"__APP_LAYOUT_CODE__"';
  const ROUTE_MARKER = '"__ROUTE_CODE__"';
  const HOME_MARKER = '"__HOME_CODE__"';
  const NO_HOME_MARKER = '"__NO_HOME_ROUTES__"';
  // Docs and guides are their own surface, outside the feed layout, but the
  // page still asked for the feed layout's code (198 files) alongside the app
  // and for its own only after the app had run. Pattern first, then the source
  // files the page starts from. index.html asks for these INSTEAD of the feed
  // layout on a matching address.
  const ROUTES: Array<[string, string[]]> = [
    ['^/arcade/gods-eye/?$', ['pages/ArcadeGamePage.tsx']],
    ['^/(?:docs|guides)(?:/|$)', ['pages/DocsSurface.tsx']],
    ['^/(?:guides|docs/blog)/[^/]+', ['pages/docs/BlogPost.tsx']],
  ];
  let pages: PageStartFiles | undefined;
  return {
    name: 'post-link-code',
    apply: 'build' as const,
    // What a page starts with is known once index.html is made, after the
    // other files were named, so its files are written beside them here.
    writeBundle(options: { dir?: string }) {
      if (!pages || !options.dir) return;
      for (const { fileName, source } of pages.files) writeFileSync(path.join(options.dir, fileName), source);
      console.log(`[post-link-code] ${pages.names.length} pages start with their own shape, answers and code`);
    },
    transformIndexHtml: {
      order: 'post' as const,
      async handler(html: string, ctx: { bundle?: Record<string, any> }) {
        const bundle = ctx.bundle;
        if (!bundle) return html;
        if (!html.includes(MARKER)) {
          console.warn('[post-link-code] marker not found in index.html: post links load their code in turn again');
          return html;
        }

        // The chunk a source file was built into. A file other code imports
        // statically too (the live player is one) has no chunk named for it
        // as an entry, so fall back to whichever chunk holds the module.
        const chunkOf = (suffix: string): string | undefined => {
          let holder: string | undefined;
          for (const [fileName, chunk] of Object.entries(bundle)) {
            if (chunk.type !== 'chunk') continue;
            const facade = chunk.facadeModuleId?.replace(/\\/g, '/');
            if (facade?.endsWith(suffix)) return fileName;
            if (!holder && (chunk.moduleIds as string[] | undefined)?.some((id) => id.replace(/\\/g, '/').endsWith(suffix))) {
              holder = fileName;
            }
          }
          return holder;
        };
        /** A chunk, what it imports, and the stylesheets those carry. */
        const closure = (roots: Array<string | undefined>, skip: Set<string>): string[] => {
          const seen = new Set<string>();
          const out: string[] = [];
          const visit = (fileName: string) => {
            if (seen.has(fileName)) return;
            seen.add(fileName);
            const chunk = bundle[fileName];
            if (!chunk || chunk.type !== 'chunk') return;
            if (!skip.has(fileName)) out.push(fileName);
            for (const css of chunk.viteMetadata?.importedCss ?? []) {
              if (!seen.has(css) && !skip.has(css)) out.push(css);
              seen.add(css);
            }
            for (const imp of chunk.imports as string[]) visit(imp);
          };
          for (const root of roots) if (root) visit(root);
          return out;
        };

        // What index.html already asks for: the app's own chunks and
        // stylesheet, and the wallet closure.
        const linked = new Set<string>();
        for (const tag of html.matchAll(/<(?:link|script)\b[^>]*>/g)) {
          const asset = tag[0].match(/\b(?:href|src)="\/(assets\/[^"]+)"/);
          if (asset) linked.add(asset[1]);
        }

        const postPage = chunkOf('pages/app/SinglePostPage.tsx');
        const player = chunkOf('components/app/cards/LiveStreamCard.tsx');
        const article = chunkOf('components/app/article/ArticleReader.tsx');
        const chat = chunkOf('components/app/cards/LivePostChat.tsx');
        const fullScreenChat = chunkOf('pages/app/FullScreenChatPage.tsx');
        const appLayout = chunkOf('components/app/AppLayout.tsx');
        const layoutCode = closure([appLayout], linked);
        const sidebar = chunkOf('components/app/AppSidebar.tsx');
        const sidebarCode = closure([sidebar], new Set([...linked, ...layoutCode]));
        // The side menu itself, which only a computer draws.
        const menus = chunkOf('components/app/navigation/ComputerMenus.ts') ?? chunkOf('components/app/navigation/DesktopSidebar.tsx');
        const menuCode = closure([menus], new Set([...linked, ...layoutCode, ...sidebarCode]));
        if (!menus || !menuCode.includes(menus)) throw new Error('Phones must not download the computer side menu');
        const bottomNavCode = closure([chunkOf('components/app/MobileBottomNav.tsx')], new Set([...linked, ...layoutCode]));
        // The welcome screen needs the Home controls but not the hidden cards.
        const homeCode = closure([chunkOf('pages/app/HomePage.tsx')], new Set([...linked, ...layoutCode]));
        if (!sidebar || !sidebarCode.includes(sidebar) || homeCode.includes(sidebar) || bottomNavCode.includes(sidebar)) {
          throw new Error('The phone welcome must not import the desktop sidebar');
        }
        const cards = chunkOf('components/app/feeds/HomeFeed.tsx');
        if (!cards) throw new Error('Missing Home feed in the route preload graph');
        const feedCode = closure([cards], new Set([...linked, ...layoutCode, ...homeCode]));
        // A static import from Home or its shell bypasses the welcome preload
        // decision even when the lazy loader itself still passes unit tests.
        if (!feedCode.includes(cards)) {
          throw new Error('HomeFeed entered the initial welcome graph. Keep the cards behind the Home feed loader.');
        }
        const carried = new Set([...linked, ...layoutCode]);
        const started = pages = await pageStartFiles(__dirname, (sources, alone) => {
          const code = sources.map(chunkOf);
          return code.every(chunk => chunk) ? closure(code, alone ? linked : carried) : null;
        }, publicDatabase());
        html = html.replace(CHAT_MARKER, () => JSON.stringify(closure([fullScreenChat], linked)))
          .replace(APP_LAYOUT_MARKER, () => JSON.stringify(layoutCode))
          .replace('"__SIDEBAR_CODE__"', () => JSON.stringify(sidebarCode))
          .replace('"__COMPUTER_MENU_CODE__"', () => JSON.stringify(menuCode))
          .replace('"__BOTTOM_NAV_CODE__"', () => JSON.stringify(bottomNavCode))
          .replace(HOME_MARKER, () => JSON.stringify(homeCode))
          .replace('"__PAGE_CODE__"', () => JSON.stringify({ h: started.hash, n: started.names, a: started.alone }))
          .replace('"__HOME_FEED_CODE__"', () => JSON.stringify(feedCode))
          .replace(NO_HOME_MARKER, () => JSON.stringify(PAGES_WITHOUT_HOME_PATTERN));
        console.log(`[post-link-code] layout ${layoutCode.length} files, Home ${homeCode.length} more, feed ${feedCode.length} more`);
        // One shared list of file names, and for each route the places in it,
        // so a file many pages share is written into index.html once.
        if (html.includes(ROUTE_MARKER)) {
          const files: string[] = [];
          const place = new Map<string, number>();
          const routes: Array<[string, number[]]> = [];
          for (const [pattern, sources] of ROUTES) {
            const roots = sources.map(chunkOf);
            if (roots.some((root) => !root)) {
              console.warn(`[post-link-code] no chunk for ${sources.join(', ')}: ${pattern} loads its code in turn`);
              continue;
            }
            routes.push([pattern, closure(roots, linked).map((file) => {
              if (!place.has(file)) { place.set(file, files.length); files.push(file); }
              return place.get(file)!;
            })]);
          }
          const text = JSON.stringify({ f: files, r: routes });
          console.log(`[post-link-code] ${routes.length} landing routes, ${files.length} files, ${Math.round(text.length / 1024)} KB of index.html`);
          html = html.replace(ROUTE_MARKER, () => text);
        }
        if (!postPage || !player || !chat) {
          console.warn(
            `[post-link-code] chunk not found (post page ${postPage}, player ${player}, chat ${chat}): ` +
              'post links load their code in turn again',
          );
          return html;
        }
        const route = closure([postPage], linked);
        const live = closure([player, chat], new Set([...linked, ...route]));

        const kb = (files: string[]) =>
          Math.round(
            files.reduce((sum, f) => {
              const item = bundle[f];
              return sum + (item?.code?.length ?? item?.source?.length ?? 0);
            }, 0) / 1024,
          );
        console.log(
          `[post-link-code] post page ${route.length} files ${kb(route)} KB, ` +
            `live player and chat ${live.length} files ${kb(live)} KB`,
        );
        return html.replace(MARKER, () => JSON.stringify({ r: route, l: live, a: article ? closure([article], new Set([...linked, ...route])) : [] }));
      },
    },
  };
}

/**
 * Prerender the signed-out welcome panel into index.html.
 *
 * The panel is the home page's LCP element and used to be painted only once the
 * entry chunk had downloaded and run. scripts/build-home-intro-html.mjs renders
 * the real component (home-intro/HomeIntroPanel.tsx) to static HTML; it goes
 * into the boot skeleton's slot so the plate is on screen from the first HTML
 * paint, and React's first render replaces it with identical DOM. The inline
 * boot script hides it (data-home-intro="off") under the same conditions
 * HomeIntro itself would not render: off the root route, signed in, dismissed.
 *
 * Fails soft: any error keeps the grey skeleton card and warns, so a broken
 * prerender degrades the first paint rather than the build. If the panel is
 * missing from a deploy, look for this warning in the build log.
 */
function prerenderHomeIntroPlugin() {
  const slot = '<div class="bskel-card" data-home-intro-slot></div>';
  return {
    name: 'prerender-home-intro',
    apply: 'build' as const,
    transformIndexHtml: {
      order: 'pre' as const,
      handler(html: string) {
        if (!html.includes(slot)) {
          console.warn('[prerender-home-intro] slot not found in index.html — panel not prerendered');
          return html;
        }
        try {
          const markup = execFileSync(process.execPath, ['scripts/build-home-intro-html.mjs'], {
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'inherit'],
            maxBuffer: 8 * 1024 * 1024,
          });
          if (!markup.includes('dehub-intro')) throw new Error('no panel markup in output');
          console.log(`[prerender-home-intro] injected ${(markup.length / 1024).toFixed(1)} KB of welcome-panel HTML`);
          // The trailing marker lets index.html keep the panel unpainted until
          // the parser has reached its end (see [data-intro-done] there).
          // Lazy pictures stay out of the way of everyone who does not
          // see the panel. The head asks for the ones that matter early.
          const pictures = markup.replace(/<img (?![^>]*\bloading=)/g, '<img loading="lazy" ');
          return html.replace(slot, () => `<!--home-intro-start--><div data-prerendered-intro>${pictures}<i data-intro-done hidden></i></div><!--home-intro-end-->`);
        } catch (e) {
          console.warn('[prerender-home-intro] failed — keeping the skeleton card', e);
          return html;
        }
      },
    },
  };
}

/**
 * Drop the :-webkit-any() and :-moz-any() copies of every :is() rule.
 *
 * The stylesheet is written for the script target (Chrome 80, Firefox 72), and
 * those two do not know :is(), so the minifier writes each rule that uses it a
 * second time with the old spelling: 829 selectors in the main sheet, 18% of
 * its bytes. A current browser still has to parse the copies, and because the
 * old spelling gives it nothing to index a rule by, it tries each copy against
 * every element on every restyle. Measured on the live Home feed, a restyle of
 * the whole page took 142 ms with them and 114 ms without.
 *
 * Only rules made of nothing but the old spelling go, so every rule a browser
 * from 2021 on reads is left exactly as it was written. Chrome 80 to 87 and
 * Firefox 72 to 77 lose the rules that used :is().
 */
function dropLegacyAnySelectorsPlugin() {
  const LEGACY = /:-(?:webkit|moz)-any\(/;
  return {
    name: 'drop-legacy-any-selectors',
    apply: 'build' as const,
    generateBundle: {
      order: 'pre' as const,
      async handler(_options: unknown, bundle: Record<string, { type: string; fileName: string; source?: string | Uint8Array }>) {
        const { default: postcss } = await import('postcss');
        let dropped = 0;
        let saved = 0;
        for (const asset of Object.values(bundle)) {
          if (asset.type !== 'asset' || !asset.fileName.endsWith('.css') || asset.source == null) continue;
          const css = typeof asset.source === 'string' ? asset.source : Buffer.from(asset.source).toString('utf8');
          if (!LEGACY.test(css)) continue;
          const root = postcss.parse(css);
          root.walkRules((rule) => {
            if (rule.parent?.type === 'atrule' && /keyframes$/.test((rule.parent as { name: string }).name)) return;
            if (rule.selectors.every((selector) => LEGACY.test(selector))) { rule.remove(); dropped++; }
          });
          root.walkAtRules((at) => { if (at.nodes && at.nodes.length === 0) at.remove(); });
          const out = root.toString();
          saved += css.length - out.length;
          asset.source = out;
        }
        if (dropped) console.log(`[drop-legacy-any-selectors] ${dropped} rules, ${Math.round(saved / 1024)} KB`);
      },
    },
  };
}

/**
 * Theme rules that test an ancestor's class by a piece of its name
 * (`[class*="bg-black/"] *`) make every class change restyle everything inside
 * the element it happened on. See scripts/class-attr-selectors.mjs: each such
 * test is written out as the classes it stands for, which match the same
 * elements and tell the browser which class changes matter.
 *
 * Runs on the finished stylesheets, where every class the build uses is
 * known, and before the first-frame rules are picked out of the main one.
 */
function indexClassAttributeSelectorsPlugin() {
  return {
    name: 'index-class-attribute-selectors',
    apply: 'build' as const,
    generateBundle: {
      order: 'pre' as const,
      async handler(_options: unknown, bundle: Record<string, { type: string; fileName: string; source?: string | Uint8Array }>) {
        const { default: postcss } = await import('postcss');
        // @ts-expect-error plain .mjs build script, no types
        const { collectClassNames, indexClassAttributeSelectors } = await import('./scripts/class-attr-selectors.mjs');
        // @ts-expect-error plain .mjs build script, no types
        const { wrapThemeGatedRules } = await import('./scripts/theme-gated-rules.mjs');
        // @ts-expect-error plain .mjs build script, no types
        const { indexIsSelectors } = await import('./scripts/index-is-selectors.mjs');
        const sheets = [];
        for (const asset of Object.values(bundle)) {
          if (asset.type !== 'asset' || !asset.fileName.endsWith('.css') || asset.source == null) continue;
          const css = typeof asset.source === 'string' ? asset.source : Buffer.from(asset.source).toString('utf8');
          sheets.push({ asset, css, root: postcss.parse(css) });
        }
        const names: Set<string> = collectClassNames(sheets.map((sheet) => sheet.root));
        let conditions = 0;
        let added = 0;
        let gated = 0;
        let wrappers = 0;
        let listed = 0;
        for (const sheet of sheets) {
          const changed: { conditions: number } = indexClassAttributeSelectors(sheet.root, names);
          // Rules for a look that is not in use: src/lib/theme-gated-styles.ts
          // switches these wrappers off until <html> asks for that look.
          const wrapped: { rules: number; wrappers: number } = wrapThemeGatedRules(sheet.root, postcss);
          wrapped.rules += wrapColourfulRules(sheet.root);
          // `:is(.a, .b)` on the styled element, written out so it is only
          // tried on elements that can match. See scripts/index-is-selectors.mjs.
          const written: { rules: number } = indexIsSelectors(sheet.root);
          listed += written.rules;
          if (!changed.conditions && !wrapped.rules && !written.rules) continue;
          const out = sheet.root.toString();
          conditions += changed.conditions;
          gated += wrapped.rules;
          wrappers += wrapped.wrappers;
          added += out.length - sheet.css.length;
          sheet.asset.source = out;
        }
        if (conditions || gated || listed) console.log(`[index-class-attribute-selectors] ${conditions} conditions, ${listed} lists, ${gated} theme rules in ${wrappers} wrappers, ${Math.round(added / 1024)} KB`);
      },
    },
  };
}

/**
 * First paint from the HTML alone.
 *
 * The main stylesheet (~130 KB compressed) was render-blocking, so the boot
 * skeleton and the prerendered welcome card, both already in index.html,
 * waited on it. The rules those two need (scripts/critical-css.mjs, ~11 KB
 * compressed) are inlined in its place and the full sheet loads after the
 * first frame: that frame is drawn from the document itself.
 * (PSI's test machine also draws nothing for ~2.4 s on any page with a
 * blocking external stylesheet, ours or anyone's, and paints at once without.)
 *
 * Only for the looks the inlined rules were picked for: Legacy or explicit Winter
 * Drops, dark tone, default settings. On a phone every other look does the same
 * with the full sheet: src/build/first-frame-looks.ts adds what its first frame
 * needs. On a wide screen anything else (a saved theme, dimmed lights, line
 * separators), and an OBS overlay everywhere, keeps the blocking stylesheet,
 * written by the same inline script, so nobody ever sees a restyle.
 *
 * window.__mainCss() starts the full sheet and resolves when it has applied.
 * The entry starter below calls it once the first frame is on screen and
 * waits for it, so the app never renders against partial CSS. It is not even
 * requested before that frame: Lighthouse bills to FCP and LCP whatever
 * finished downloading before the paint, and on its test machine the first
 * frame comes late enough that a preloaded sheet always had.
 */
function inlineCriticalCssPlugin() {
  const lookAssets = new Map<string, string>();
  return {
    name: 'inline-critical-css',
    apply: 'build' as const,
    writeBundle(options: { dir?: string }) {
      const assets = path.join(options.dir || path.resolve(__dirname, 'dist'), 'assets');
      for (const [file, source] of lookAssets) writeFileSync(path.join(assets, file), source);
    },
    transformIndexHtml: {
      order: 'post' as const,
      async handler(html: string, ctx: { bundle?: Record<string, { type: string; fileName: string; source?: string | Uint8Array }> }) {
        const tag = /<link rel="stylesheet" crossorigin href="(\/assets\/index-[^"]+\.css)">/;
        const m = html.match(tag);
        const asset = m && ctx.bundle?.[m[1].slice(1)];
        if (!m || !asset || asset.type !== 'asset' || asset.source == null) {
          console.warn('[inline-critical-css] main stylesheet not found; leaving it render-blocking');
          return html;
        }
        try {
          // @ts-expect-error plain .mjs build script, no types
          const { extractCriticalCss } = await import('./scripts/critical-css.mjs');
          const css = typeof asset.source === 'string' ? asset.source : Buffer.from(asset.source).toString('utf8');
          const critical: string = await extractCriticalCss(html, css);
          if (critical.includes('</style')) throw new Error('critical CSS contains a closing style tag');
          const { default: postcss } = await import('postcss');
          // @ts-expect-error plain .mjs build script, no types
          const { splitWideUtilities } = await import('./scripts/wide-utilities.mjs');
          const root = postcss.parse(css);
          const wide: string = splitWideUtilities(root);
          if (/<\/style/i.test(wide)) throw new Error('unsafe inline stylesheet');
          const href = m[1];
          // The full sheet ready made for each look below, and its parts for a
          // phone's first visit.
          const looks: Record<string, string> = {};
          const phoneParts: Record<string, string[]> = {};
          for (const theme of ['winter', 'system']) {
            const source = stylesForLook(wide ? root.toString() : css, { 'data-theme': theme, 'data-system-tone': 'dark' });
            const file = 'look-' + theme + '-' + createHash('sha256').update(source).digest('hex').slice(0, 16) + '.css';
            const parts = phoneStyles(source);
            for (const part of [{ file, source }, ...parts]) lookAssets.set(part.file, part.source);
            looks[theme] = '/assets/' + file;
            phoneParts[theme] = parts.map(part => part.file);
          }
          const loader = [
            `<style data-critical>${critical}${firstFrameLooks(css)}</style>`,
            '<script>(function(){var d=document,s=d.documentElement.dataset,h=' + JSON.stringify(href) + ',p;',
            'var made=(s.theme==="winter"||s.theme==="system")&&s.systemTone==="dark"&&s.shortsEnabled==="true"&&s.sidebarCollapsed==="false"&&s.dimLights==="false"&&!("feedSep" in s)&&!("chatOwnBubble" in s);',
            // On a phone, index.html alone draws the first frame of every look.
            'if(!("obsOverlay" in s)&&(made||matchMedia("(max-width:767px)").matches)){',
            activateStyles,
            'var v=made?' + JSON.stringify(looks) + '[s.theme]:h;',
            'if(made){' + phoneStyleLoader(phoneParts) + '}',
            // Reserve the first transfer for the inline welcome and its art.
            'if(s.feedLoading!=="on"&&!d.hidden&&!(navigator.connection&&navigator.connection.saveData)){var hint=d.createElement("link");hint.rel="preload";hint.as="style";hint.crossOrigin="";hint.fetchPriority="low";hint.href=v;hint.setAttribute("data-shell-style","");d.head.appendChild(hint);}',
            'window.__mainCss=function(prepare){if(p)return p;var l=d.createElement("link"),c=d.querySelector("style[data-critical]");l.rel="stylesheet";l.crossOrigin="";l.href=v;l.setAttribute("data-main-css","");if(made)l.dataset.sheetLook=s.theme;',
            // Vite looks for the sheet under its own name before a route loads it again.
            'var own=made&&d.createElement("link");if(own){own.rel="stylesheet";own.crossOrigin="";own.href=h;own.setAttribute("disabled","");}',
            'if(prepare){l.media="not all";l.fetchPriority="high";}',
            'p=new Promise(function(r){l.onload=l.onerror=r;}).then(function(){if(prepare)return activate([l],prepare);retire([l]);});if(c)c.insertAdjacentElement("afterend",l);else d.head.appendChild(l);if(own)l.insertAdjacentElement("beforebegin",own);return p;};}',
            `else{d.write('<link rel="stylesheet" crossorigin href="'+h+'">');}})();</script>`,
            `<noscript><link rel="stylesheet" crossorigin href="${href}"></noscript>`,
          ].join('');
          console.log(`[inline-critical-css] ${Math.round(css.length / 1024)} KB stylesheet, ${Math.round(critical.length / 1024)} KB inlined for the first frame`);
          html = inlineStartupStyle(html, file => {
            const sheet = ctx.bundle?.[file];
            if (sheet?.type !== 'asset' || sheet.source == null) return;
            return typeof sheet.source === 'string' ? sheet.source : Buffer.from(sheet.source).toString('utf8');
          });
          if (!wide) return html.replace(tag, () => loader);
          const output = html.replace(tag, () => loader + '<style data-wide-utilities>' + wide + '</style>');
          asset.source = root.toString();
          return output;
        } catch (e) {
          console.warn('[inline-critical-css] failed; leaving the stylesheet render-blocking', e);
          return html;
        }
      },
    },
  };
}

/**
 * Let the first frame paint before the entry chunk runs.
 *
 * Vite emits `<script type="module" src=entry>`. A module script is deferred,
 * so it runs the moment parsing ends — and this document parses in a few ms.
 * On a fast connection the entry (≈530 KB compressed) is often in hand before
 * the render-blocking stylesheet has resolved, so the browser's first chance to
 * paint arrives with the entry already queued: it evaluates the bundle and
 * React's first render BEFORE painting anything, including the welcome panel
 * that index.html now carries prerendered precisely so it can paint first.
 * Lighthouse (which models from an unthrottled trace) then reports a first
 * paint of 6 s on a phone with the panel sitting in the HTML the whole time.
 *
 * This swaps the tag for an inline starter that fetches and import()s the
 * entry only once the first frame is on screen (the browser's own first-paint
 * entry; where that is not reported, the frame after the first one).
 *
 * Nothing of the app is even downloaded before that paint. An early
 * modulepreload looked free, but on a one or two core phone (and on PSI's
 * test machine) compiling 2.3 MB off the main thread starved the compositor:
 * the main thread sat idle for 600 ms with no frame, then the entry ran and
 * the frame waited on it again (first paint 2.4 s for a card that is in the
 * HTML). Lighthouse also bills every script that finished before the LCP
 * paint to LCP, so the early download alone put its simulated LCP near 11 s.
 * A background tab never gets a frame, so a 4 s timer and a visibility
 * listener start it there. The user-timing marks entry-start:paint|frame|timer
 * and first-raf show which path ran in a Lighthouse report.
 * import() of the same module twice is one evaluation, so both paths are safe.
 *
 * scripts/check-entry-bundle.mjs finds the entry through the data-entry link.
 */
function startEntryAfterFirstPaintPlugin() {
  return {
    name: 'start-entry-after-first-paint',
    apply: 'build' as const,
    transformIndexHtml: {
      order: 'post' as const,
      handler(html: string, ctx: { bundle?: Record<string, any> }) {
        const tag = /<script type="module" crossorigin src="(\/assets\/index-[^"]+\.js)"><\/script>/;
        const m = html.match(tag);
        if (!m) {
          console.warn('[start-entry-after-first-paint] entry <script> not found — leaving index.html as Vite wrote it');
          return html;
        }
        const entry = m[1];
        // Only evaluate static dependencies already required by this entry.
        // Reject any graph leading back into the app (including via a cycle).
        const bundle = ctx.bundle;
        const independent = (file: string, seen = new Set<string>()): boolean => {
          if (seen.has(file)) return true;
          if (!/^assets\/(?:vendor-(?:react|animation|icons|supabase|locale)|rolldown-runtime)-[\w-]+\.js$/.test(file)) return false;
          const chunk = bundle?.[file];
          if (chunk?.type !== 'chunk') return false;
          seen.add(file);
          return chunk.imports.every((dep: string) => independent(dep, seen));
        };
        const imports = new Set<string>(bundle?.[entry.slice(1)]?.imports ?? []);
        for (const tag of html.matchAll(/<link\b[^>]*rel="modulepreload"[^>]*>/g)) {
          if (tag[0].includes('data-prefetch-only')) continue;
          const path = tag[0].match(/href="\/([^"]+)"/);
          if (path) imports.add(path[1]);
        }
        const libraries = [...imports].filter(file => file.startsWith('assets/vendor-') && independent(file));
        const theme = [...imports].find(file =>
          /^assets\/startup-theme-[\w-]+\.js$/.test(file) &&
          bundle?.[file]?.imports?.every((dep: string) => /^assets\/rolldown-runtime-/.test(dep) && independent(dep))
        );
        // Walk only the entry's static imports, in evaluation order. Stop at
        // the first unknown dependency. In particular, never enter an app
        // cycle or execute a route just because it has a preload hint.
        const stages: string[] = [];
        const visited = new Set<string>();
        const visitStage = (file: string): boolean => {
          if (visited.has(file) || independent(file)) return true;
          if (file === theme) return true;
          if (!/^assets\/startup-(?:guards|locale|session|boundary)-[\w-]+\.js$/.test(file)) return false;
          const chunk = bundle?.[file];
          if (chunk?.type !== 'chunk') return false;
          visited.add(file);
          if (!chunk.imports.every(visitStage)) return false;
          stages.push(file);
          return true;
        };
        bundle?.[entry.slice(1)]?.imports.every(visitStage);
        // The bundler may list the translation imports ahead of the side
        // effect that protects storage. Run the independent guards first.
        const guards = stages.findIndex(file => file.startsWith('assets/startup-guards-'));
        if (guards > 0) stages.unshift(...stages.splice(guards, 1));
        console.log('[startup] ordered entry dependencies', stages);
        // Every modulepreload (the entry's vendor chunks and the low-priority
        // wallet set) moves into an inert <template>: nothing in it is fetched
        // or compiled until the starter copies it into <head>. The tags keep
        // their exact text, so the build checks that read them still do.
        const preloads: string[] = [];
        let out = html.replace(/[ \t]*<link\b[^>]*\brel="modulepreload"[^>]*>\n?/g, (tag) => { preloads.push(tag.trim()); return ''; });
        // Small ones first: what is still loading when the first photo's address
        // is known holds that photo up the least (src/boot/first-posts.ts).
        const size = (tag: string) => bundle?.[tag.match(/href="\/([^"]+)"/)?.[1] ?? '']?.code?.length ?? 0;
        preloads.push(`<link rel="modulepreload" data-entry crossorigin href="${entry}">`);
        preloads.sort((a, b) => size(a) - size(b));
        const starter = [
          `<template id="boot-preloads">${preloads.join('')}</template>`,
          '<script>(function(){var s=0,d=document,e=' + JSON.stringify(entry) + ';',
          'function mark(n){try{performance.mark(n);}catch(x){}}',
          // No module may start before the names are here (src/boot/code-names.ts).
          'function load(f){return window.__codeReady.then(function(){return import(window.__codeUrl(f));});}',
          'mark("boot-vis:"+d.visibilityState);',
          'function add(q){var t=d.getElementById("boot-preloads");if(!t||!t.content)return;var l=t.content.querySelectorAll(q),k=0,phone=d.documentElement.dataset.phoneWelcome==="on";',
          'function batch(){var frag=d.createDocumentFragment(),end=phone?Math.min(k+12,l.length):l.length;',
          'for(;k<end;k++)frag.appendChild(l[k].cloneNode(true));if(window.__queueCode)window.__queueCode(frag);else d.head.appendChild(frag);if(k<l.length)setTimeout(batch,0);}batch();}',
          // What was painted can be Home from the phone's own memory, with this page
          // still coming in (src/boot/home-start.ts): the rest of it is needed first.
          'function go(r){if(s)return;if(!d.getElementById("root")){window.__pageHere=function(){go(r);};d.addEventListener("DOMContentLoaded",window.__pageHere);return;}',
          's=1;mark("entry-start:"+r);var prepare;',
          // The first cards go before the full styles (src/boot/first-posts.ts).
          'prepare=function(){return window.__firstCards;};',
          'var css=window.__mainCss&&window.__mainCss(prepare);add("link:not([data-prefetch-only])");',
          // Give each library its own evaluation opportunity while the entry
          // downloads. Standard imports reuse the same browser module map.
          'function routes(){if(window.__preloadRouteCode)window.__preloadRouteCode();add("link[data-prefetch-only]");}',
          'var stages=[],i=0;if(/^\\/(?:app\\/?)?$/.test(location.pathname)&&(d.documentElement.dataset.phoneWelcome==="on"||matchMedia("(min-width:1024px)").matches)){',
          'stages=' + JSON.stringify(stages) + ';',
          JSON.stringify(libraries) + '.forEach(function(f){load(f).catch(function(){});});',
          'setTimeout(routes,0);}else routes();',
          // All files are already downloading. A task between imports lets
          // the browser paint and process input even on a warm cache.
          'function run(){if(i<stages.length){var f=stages[i++];mark("entry-stage:"+f);load(f).then(function(){setTimeout(run,0);},entry);return;}entry();}',
          ENTRY_RECOVERY,
          'function entry(){mark("entry-import");load(e.slice(1)).catch(function(x){entryLost(e,x);});}',
          // The first photo goes first (src/boot/first-posts.ts): starting the
          // app asks for all of its files at once.
          'function start(){if(window.__firstPhoto)window.__firstPhoto.then(run);else run();}',
          'if(css)css.then(function(){setTimeout(start,0);});else start();}',
          'function afterPaint(){var p=0,sup=0;function f(r){if(p)return;p=1;setTimeout(function(){go(r);},0);}',
          'try{sup=PerformanceObserver.supportedEntryTypes.indexOf("paint")>=0;if(sup)new PerformanceObserver(function(l,o){o.disconnect();f("paint");}).observe({type:"paint",buffered:true});}catch(x){sup=0;}',
          'requestAnimationFrame(function(){mark("first-raf");if(sup)setTimeout(function(){f("frame");},1000);else requestAnimationFrame(function(){f("frame");});});}',
          'if(d.visibilityState==="hidden"){d.addEventListener("visibilitychange",function v(){if(d.visibilityState==="visible"){d.removeEventListener("visibilitychange",v);afterPaint();}});}',
          'else{afterPaint();}',
          'setTimeout(function(){go("timer");},4000);})();</script>',
        ].join('');
        console.log(`[start-entry-after-first-paint] ${entry} now starts after the first frame`);
        return out.replace(tag, starter);
      },
    },
  };
}

// https://vitejs.dev/config/
// The app loads this module in an isolated WebView, without booting the site.
const phoneLiveMixer: Plugin = {
  name: 'phone-live-mixer',
  apply: 'build',
  buildStart() {
    this.emitFile({
      type: 'chunk',
      id: path.resolve(__dirname, 'src/lib/live/phone-mixer.ts'),
      fileName: 'assets/riftn-live-mixer-v1.js',
    });
  },
};

export default defineConfig(({ mode, command }) => ({
  server: {
    host: "::",
    // 8080 stays the default so nothing about the normal `npm run dev` changes.
    // Honouring PORT lets a second checkout run alongside the first instead of
    // failing on a busy port.
    port: Number(process.env.PORT) || 8080,
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
      "Cross-Origin-Embedder-Policy": "unsafe-none",
    },
  },
  preview: {
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
      "Cross-Origin-Embedder-Policy": "unsafe-none",
    },
  },
  plugins: [
    phoneLiveMixer,
    { name: 'compact-boot-head', apply: 'build', transformIndexHtml: { order: 'pre', handler: compactBootHead } },
    firstPostsPlugin(__dirname, publicDatabase()),
    builtInWordsPlugin(__dirname),
    sharedTranslationPlugin(),
    iconImportsPlugin(),
    walletImportsPlugin(),
    quietSheetsPlugin(),
    react(),
    blogManifestPlugin(),
    buildVersionPlugin(),
    fileLists.plugin,
    preloadApplicationPlugin(),
    preloadWalletChunkPlugin(),
    postLinkCodePlugin(),
    bootProfileRoutesPlugin(),
    prerenderHomeIntroPlugin(),
    dropLegacyAnySelectorsPlugin(),
    indexClassAttributeSelectorsPlugin(),
    inlineCriticalCssPlugin(),
    startEntryAfterFirstPaintPlugin(),
    tvLiteAssetsPlugin(),
    warGameCorsPlugin(),
    mcpPlugin(),
    // Last: it names the files after what the steps above left in them.
    steadyNamesPlugin(__dirname),
  ].filter(Boolean),

  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: [
      // The copies nested in the other Radix packages (1.2.3) hand every
      // trigger a new ref on each render, so each tooltip and menu on a card
      // drew itself again after every redraw. The app's own copy keeps the ref.
      "@radix-ui/react-slot",
      "@web3auth/modal",
      "@web3auth/no-modal",
      "@web3auth/account-abstraction-provider",
      "@toruslabs/base-controllers",
      "@toruslabs/ethereum-controllers",
      "permissionless",
      "viem",
      "@wagmi/core",
      "@wagmi/connectors",
      "@metamask/sdk",
      "@rainbow-me/rainbowkit",
    ],
  },
  define: {
    global: 'globalThis',
    ...(command === 'build' && {
      __EN_CORE_FALLBACKS__: JSON.stringify(englishCoreFallbacks(
        JSON.parse(readFileSync(path.resolve(__dirname, 'src/i18n/core-en.json'), 'utf8')),
      )),
    }),
  },
  // Emit JSON modules as JSON.parse("...") rather than object literals. The
  // eager en.json is ~316KB and a string parses far faster than the same
  // object as JS. Only default imports of JSON work under this setting.
  json: {
    stringify: true,
  },
  // Strip console.log/debug from production output (289 call sites, several in
  // per-message/per-scroll hot paths like dm-socket + AuthProvider). `pure`
  // drops only the listed calls — console.warn/error survive for diagnostics.
  esbuild: mode === 'development' ? undefined : {
    pure: ['console.log', 'console.debug'],
  },
  build: {
    target: ['es2020', 'safari14'],
    modulePreload: { resolveDependencies: fileLists.resolveDependencies },
    // Gzip-size reporting over this many chunks exhausted the build heap.
    reportCompressedSize: false,
    // Several WebP icons in src/assets/icons are under the 4 KB default and
    // would be inlined as data: URIs. BrandIcon and WarHudIcon pick the themed
    // replacement by matching the file name in the URL, which a data: URI no
    // longer carries, so keep them as files. The small badge stills stay files
    // too: a screen fetches only its own density. Everything else keeps the default.
    assetsInlineLimit: (filePath: string) =>
      /[\\/]src[\\/]assets[\\/](icons|badges[\\/]small)[\\/][^\\/]+\.webp$/.test(filePath) ? false : undefined,
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        // Files import each other's parts by their own names, not by a letter
        // that goes by their order: one more part taken from React gave all the
        // others another letter, and every file that uses React another text.
        minifyInternalExports: false,
        // Vite 8 bundles with Rolldown, which (unlike Rollup under Vite 5) does
        // not fold modules shared between the entry and lazy routes back into
        // the entry. Left on its own it split the boot path into ~280 chunks,
        // 200 of them under 5 KB, every one a modulepreload the phone fetches
        // and evaluates before first paint: first paint went 4.7-5.7 s ->
        // 6.8-7.0 s on Lighthouse's phone profile after the upgrade (#1901).
        // The 'boot' group gathers everything on the initial (static) path that
        // no vendor group claims into one chunk. Lazy-only modules carry no
        // $initial tag, so routes, the wallet stack and theme extras stay split.
        codeSplitting: {
          groups: [
            { name: startIconsName, debugName: 'start-icons', priority: 11 },
            { name: vendorChunkName, debugName: 'vendor', priority: 10 },
            ...walletPartGroups.map((group, i) => ({ ...group, priority: 19 - i })),
            // These are static on every boot. Keep them on the eager budget
            // while giving desktop Home task boundaries before the main entry.
            { name: 'startup-guards', test: /[\\/]src[\\/]lib[\\/](storage-quota-guard|oauth-return|canvas-polyfills)\.ts$/, priority: 9 },
            { name: 'startup-locale', test: /[\\/]src[\\/]i18n[\\/](index|built-in-words)\.ts$/, priority: 8 },
            { name: 'startup-session', test: /[\\/]src[\\/]integrations[\\/]supabase[\\/]client\.ts$/, priority: 7 },
            { name: 'startup-boundary', test: /[\\/]src[\\/]components[\\/]ErrorBoundary\.tsx$/, priority: 6 },
            { name: 'startup-theme', test: /[\\/]src[\\/]lib[\\/]theme-gated-styles\.ts$/, priority: 6 },
            { name: 'boot', tags: ['$initial'], priority: 5 },
            // Keep App's previously static dependencies together. Routes
            // reached through dynamic imports retain their own boundaries.
            applicationGroup,
            // Assign shared static dependencies to the earliest shell that uses
            // them. Avoid a separate response and module evaluation for each
            // tiny hook shared with a later route. Keep the route boundaries.
            { name: 'WalletProviders', test: /[\\/]src[\\/]components[\\/]app[\\/]WalletProviders\.tsx$/, priority: 3 },
            { name: 'AppLayout', test: /[\\/]src[\\/]components[\\/]app[\\/]AppLayout\.tsx$/, priority: 2 },
            ...sharedPartGroups([Infinity, 60, 30, 12, 1], 1),
            { name: 'HomePage', test: /[\\/]src[\\/]pages[\\/]app[\\/]HomePage\.tsx$/, priority: 1 },
            { name: 'MobileBottomNav', test: /[\\/]src[\\/]components[\\/]app[\\/]MobileBottomNav\.tsx$/, priority: 0 },
            // Moments shares many small utilities with the full feed. Fetch
            // them with the row, leaving the viewer and post cards lazy.
            { name: 'StoryShelf', test: /[\\/]src[\\/]components[\\/]app[\\/]stories[\\/]StoryShelf\.tsx$/, priority: 0 },
            { name: 'PostFeed', test: POST_CARDS, priority: 0 },
          ],
        },
      },
    },
  },
}));

// Named vendor chunks (was output.manualChunks, which Rolldown ignores once
// codeSplitting is set).
let startIcons: Set<string> | undefined;
/** Icons the start draws, and what every icon is made with. Taken first, so no other icon comes along. */
function startIconsName(id: string, graph: Parameters<typeof startNeeds>[0]): string | null {
  if (!id.includes('/node_modules/lucide-react/')) return null;
  return (startIcons ??= startNeeds(graph, id)).has(id) ? 'vendor-icons' : null;
}

function vendorChunkName(id: string): string | null {
  // The default strings and the translation engine are on every boot path.
  // Leave the app's language choice and the lazy locale packs in place.
  if (id.includes('/node_modules/i18next/') || id.endsWith('/src/i18n/core-en.json')) {
    return 'vendor-locale';
  }
  // Shared icon modules otherwise create a separate request per icon. What
  // the start draws is already in vendor-icons (startIconsName).
  if (id.includes('/node_modules/lucide-react/')) {
    return 'more-icons';
  }
  // Three.js — only used by lazy theme backgrounds / landing hero.
  // Match ONLY the npm package: a broader '/three/' also catches
  // src/lib/three/*, whose shared imports (e.g. lib/theme-color.ts)
  // Rollup then hoists INTO vendor-three — making the entry chunk
  // statically depend on it and download three.js at boot.
  if (id.includes('node_modules/three/') || id.includes('/three@')) {
    return 'vendor-three';
  }
  // NOTE: wagmi / viem / rainbowkit / web3auth are NOT manually chunked here.
  // They have deep internal circular deps that Rollup cannot safely reorder when
  // forced into a named chunk — results in TDZ "Cannot access before initialization".
  // WalletProviders React.lazy() already moves them into an async chunk naturally.
  // Framer Motion — animation library
  if (id.includes('framer-motion')) {
    return 'vendor-animation';
  }
  // Radix UI is deliberately NOT grouped: one named chunk made every
  // primitive (menus, dialogs, sliders used by one lazy page) an eager
  // boot download. Left alone, Rollup keeps each with its importers.
  // React core. Anchored on /node_modules/<pkg>/ on purpose: a bare
  // '/react/' also matched @xyflow/react, zustand/react, valtio/react
  // and @lit/react, so the whole React Flow canvas (plus its d3-zoom,
  // d3-drag and d3-interpolate) shipped inside the eagerly preloaded
  // React chunk for every visitor, and Lighthouse traced d3's transform
  // parser forcing layout at boot. The chunk is meant to be React, the
  // DOM renderer, the scheduler and the router — nothing else.
  if (
    id.includes('/node_modules/react/') ||
    id.includes('/node_modules/react-dom/') ||
    id.includes('/node_modules/scheduler/') ||
    id.includes('/node_modules/react-router/') ||
    id.includes('/node_modules/react-router-dom/')
  ) {
    return 'vendor-react';
  }
  // Supabase client
  if (id.includes('@supabase/')) {
    return 'vendor-supabase';
  }
  return null;
}
