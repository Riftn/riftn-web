import path from 'node:path';
import { build } from 'esbuild';

/** The native WebView never loads index.html or its import map. */
export async function phoneMixerAsset(root: string) {
  const fileName = 'assets/riftn-live-mixer-v1.js';
  const result = await build({
    absWorkingDir: root,
    entryPoints: ['src/lib/live/phone-mixer.ts'],
    outfile: fileName,
    platform: 'browser',
    format: 'esm',
    target: 'es2020',
    bundle: true,
    splitting: false,
    minify: true,
    write: false,
    metafile: true,
    alias: {
      '@/lib/logger': path.join(root, 'src/lib/live/phone-mixer-log.ts'),
      '@': path.join(root, 'src'),
    },
    define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"production"' },
  });
  const outputs = Object.values(result.metafile.outputs);
  if (outputs.length !== 1 || outputs[0].imports.length ||
      Object.keys(result.metafile.inputs).some(name => /(?:^|\/)(?:@supabase|integrations\/supabase)\//.test(name))) {
    throw new Error('The phone mixer must run independently of the website');
  }
  return { type: 'asset' as const, fileName, source: result.outputFiles[0].contents };
}
