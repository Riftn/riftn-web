/**
 * Packs the code of Home and its post cards into a few files.
 *
 * On its own the bundler gives every module two screens share a file of its
 * own. Home needed 235 of them, 156 under 3 KB, and a phone pays for each one:
 * the request, the wait in the queue and the start of one more file.
 *
 * One file for all of it would be worse elsewhere: a page that needs a single
 * small helper would load the whole feed with it. So the parts that pages
 * without post cards use too are packed apart, by how many such pages use
 * them, and only what is left becomes the feed's own file.
 */
interface GraphModule {
  isEntry: boolean;
  importers: readonly string[];
  importedIds: readonly string[];
  dynamicallyImportedIds: readonly string[];
  dynamicImporters: readonly string[];
}
interface Graph {
  getModuleInfo(id: string): GraphModule | null;
}

const component = (path: string) => new RegExp(`[\\\\/]src[\\\\/]components[\\\\/]app[\\\\/]${path}\\.tsx$`);
// Guest sessions clear the viewer's referral code on every start. Keep
// this tiny helper with App so the clear doesn't pull in shared post cards.
export const applicationGroup = {
  name: 'application',
  test: /[\\/]src[\\/](?:App\.tsx|lib[\\/]share-url\.ts)$/,
  priority: 4,
};

/** What the first screen draws posts with. */
export const POST_CARDS = component('(?:feeds[\\\\/]HomeFeed|cards[\\\\/](?:VideoCard|ImageCard|PostCard))');
/** These load on every visit, in files of their own. */
const SHELL = /[\\/]src[\\/](?:main|App|components[\\/]app[\\/](?:WalletProviders|AppLayout))\.tsx$/;
/** What every visit loads around the posts. A computer's welcome page has these and no posts. */
const FRAME = /[\\/](?:HomePage|AppSidebar|MobileBottomNav|StoryShelf|NewVersionToast|SafetyGate|WinterSnow|boost-warmup)\.tsx?$/;

function reach(graph: Graph, from: Iterable<string>, step: (module: GraphModule) => readonly string[], known?: ReadonlySet<string>): Set<string> {
  const found = new Set<string>();
  const next = [...from];
  for (let id = next.pop(); id !== undefined; id = next.pop()) {
    if (found.has(id) || known?.has(id)) continue;
    found.add(id);
    const module = graph.getModuleInfo(id);
    if (module) next.push(...step(module));
  }
  return found;
}
/** Everything `roots` cannot run without. */
const needs = (graph: Graph, roots: Iterable<string>, known?: ReadonlySet<string>) => reach(graph, roots, module => module.importedIds, known);

/** Everything it takes to open the app and draw its first posts. `anyId` is any module: the way up from it leads to the app's start. */
export function startNeeds(graph: Graph, anyId: string): Set<string> {
  const above = reach(graph, [anyId], module => [...module.importers, ...module.dynamicImporters]);
  const starts = [...above].filter(id => graph.getModuleInfo(id)?.isEntry);
  const ids = reach(graph, starts, module => [...module.importedIds, ...module.dynamicallyImportedIds]);
  return needs(graph, [...ids].filter(id => SHELL.test(id) || FRAME.test(id) || POST_CARDS.test(id)));
}

/** How many lazy parts of the app without a post card in them use each module of Home: Infinity when its frame does too. */
export function countOtherUses(graph: Graph, anyId: string): Map<string, number> {
  const above = reach(graph, [anyId], module => [...module.importers, ...module.dynamicImporters]);
  const starts = [...above].filter(id => graph.getModuleInfo(id)?.isEntry);
  const ids = [...reach(graph, starts, module => [...module.importedIds, ...module.dynamicallyImportedIds])];
  const shell = needs(graph, ids.filter(id => SHELL.test(id)));
  const frame = needs(graph, ids.filter(id => FRAME.test(id)), shell);
  const feed = needs(graph, ids.filter(id => POST_CARDS.test(id)), shell);
  const home = new Set([...frame, ...feed]);
  const uses = new Map([...home].map(id => [id, 0]));
  for (const id of ids) {
    if (FRAME.test(id) || shell.has(id) || !graph.getModuleInfo(id)?.dynamicImporters.length) continue;
    const used = [...needs(graph, [id], shell)];
    if (used.some(part => POST_CARDS.test(part))) continue;
    for (const part of used) if (home.has(part)) uses.set(part, uses.get(part)! + 1);
  }
  for (const id of frame) if (feed.has(id) || uses.get(id)) uses.set(id, Infinity);
  return uses;
}

/** One file per step, most used first: what a part needs is used at least as often as the part itself. */
export function sharedPartGroups(steps: number[], priority: number) {
  let uses: Map<string, number> | undefined;
  return steps.map((least, i) => ({
    debugName: `shared-parts-${least}`,
    name(id: string, graph: Graph) {
      uses ??= countOtherUses(graph, id);
      const count = uses.get(id) ?? 0;
      return count >= least && (i === 0 || count < steps[i - 1]) ? 'PostParts' : null;
    },
    priority,
    // What only a few pages use: split by who uses it, small files merged.
    ...(least === 1 && { entriesAware: true, entriesAwareMergeThreshold: 24_000 }),
  }));
}
