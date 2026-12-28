import type { Plugin } from 'vite';

/**
 * Opening a page asks for all its files in one go, one <link> per file. The
 * bundler lists every file the page stands on for that, also the ones the
 * screen you tap on is already running. From Home that was 226 links for a
 * profile that needs 89 files, and a slow phone spent 0.16 s on adding them
 * before it could draw the answer to the tap.
 *
 * What a file imports has run before the file itself does, so those files are
 * left out of the lists in it. The lists get shorter too.
 */
interface Chunk {
  type: string;
  imports?: readonly string[];
}

/** Every file that has run once `file` runs, itself included. */
export function runsWith(bundle: Record<string, Chunk>, file: string): Set<string> {
  const found = new Set<string>();
  const next = [file];
  for (let name = next.pop(); name !== undefined; name = next.pop()) {
    if (found.has(name) || bundle[name]?.type !== 'chunk') continue;
    found.add(name);
    next.push(...(bundle[name].imports ?? []));
  }
  return found;
}

export function pageFileLists() {
  let bundle: Record<string, Chunk> = {};
  const running = new Map<string, Set<string>>();
  return {
    plugin: {
      name: 'page-file-lists',
      apply: 'build',
      generateBundle: {
        order: 'pre',
        handler(_, files) {
          bundle = files as unknown as Record<string, Chunk>;
          running.clear();
        },
      },
    } satisfies Plugin,
    /** For `build.modulePreload.resolveDependencies`. */
    resolveDependencies(file: string, files: string[], { hostId, hostType }: { hostId: string; hostType: 'html' | 'js' }): string[] {
      if (hostType !== 'js') return files;
      if (!running.has(hostId)) running.set(hostId, runsWith(bundle, hostId));
      const left = files.filter(name => !running.get(hostId)!.has(name));
      // The page's own file alone is asked for by the import itself.
      return left.length === 1 && left[0] === file ? [] : left;
    },
  };
}
