import { execFileSync } from 'node:child_process';
import { readFile, writeFile, appendFile, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import { failures, measure } from './release-budgets.mjs';
import { paintDiagnostics } from './paint-diagnostics.mjs';

export async function auditRelease(sha, origin) {
  if (!/^[a-f0-9]{40}$/.test(sha) || origin !== 'https://riftn.com') throw Error('Missing production revision');
  async function verify() {
    const response = await fetch(origin + '/version.json', { cache: 'no-store', signal: AbortSignal.timeout(10000) });
    const { id } = await response.json();
    if (!response.ok || !/^[a-f0-9]{8,40}$/.test(id) || !sha.startsWith(id)) {
      throw Error('Production does not match ' + sha);
    }
  }
  const root = await mkdtemp(join(process.env.RUNNER_TEMP, 'lighthouse-'));
  const run = (bin, args) => execFileSync(bin, args, { cwd: root, stdio: 'inherit', timeout: 90000 });
  run('npm', ['install', '--prefix', root, '--no-save', '--no-package-lock', '--ignore-scripts', 'lighthouse@13.9.1']);
  const results = { desktop: [], mobile: [] };
  const output = 'performance-results/';
  for (let i = 1; i <= 3; i++) {
    for (const [device, rows] of Object.entries(results)) {
      await verify();
      const path = join(process.cwd(), output, device + '-' + i + '.json');
      const directory = join(root, device + '-' + i);
      run(join(root, 'node_modules/.bin/lighthouse'), [
        origin + '/', ...(device === 'desktop' ? ['--preset=desktop'] : []),
        '--gather-mode=' + directory, '--audit-mode=' + directory,
        // Load the page as a visitor does. Anything the site holds back from an
        // automated browser (a seasonal intro) must count against the score here.
        '--chrome-flags=--headless --no-sandbox --disable-blink-features=AutomationControlled', '--output=json', '--output-path=' + path, '--quiet',
      ]);
      await verify();
      const report = JSON.parse(await readFile(path, 'utf8'));
      const row = measure(report, device);
      // Diagnostic output is independent of the score and budget checks.
      try {
        const detail = await paintDiagnostics(root, directory, report);
        await writeFile(path.replace(/\.json$/, '-paint.json'), JSON.stringify(detail, null, 2));
      } catch (error) {
        console.warn('Paint diagnostic unavailable', device, i, error.name, error.stack?.split('\n')[1]);
      }
      console.log(device, i, row);
      rows.push(row);
    }
  }
  const failed = Object.entries(results).flatMap(([device, rows]) =>
    failures(rows).map(metric => device + ' ' + metric));
  const summary = JSON.stringify({ sha, results, failed }, null, 2);
  await writeFile(output + 'release.json', summary);
  await appendFile(process.env.GITHUB_STEP_SUMMARY, '### Production release\n\n    ' + summary.replaceAll('\n', '\n    ') + '\n');
  if (failed.length) throw Error('Release budgets failed for ' + failed.join(', '));
}
