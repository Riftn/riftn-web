import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const policyText = fs.readFileSync('scripts/locale-policy.json', 'utf8').replace(/\r\n/g, '\n');
const policy = JSON.parse(policyText);
const groupFor = key => Object.entries(policy).find(([, keys]) => keys.includes(key))?.[0] || 'features';
const groups = ['core', 'wallet', 'creator', 'community', 'commerce', 'features'];

function localSource(root, prefix) {
  const directory = path.join(root, prefix, 'locales');
  return fs.readdirSync(directory).filter(name => name.endsWith('.json')).sort()
    .map(name => ({ name, text: fs.readFileSync(path.join(directory, name), 'utf8').replace(/\r\n/g, '\n') }));
}

function metadata(source, sourcePolicyText = policyText) {
  const sourcePolicy = JSON.parse(sourcePolicyText);
  const sourceGroupFor = key => Object.entries(sourcePolicy).find(([, keys]) => keys.includes(key))?.[0] || 'features';
  const hash = crypto.createHash('sha256').update(sourcePolicyText);
  for (const { name, text } of source) hash.update(name).update(text);
  const english = JSON.parse(source.find(file => file.name === 'en.json').text);
  const manifest = {
    version: hash.digest('hex').slice(0, 16),
    languages: source.map(file => file.name.slice(0, -5)),
    groups: Object.fromEntries(Object.keys(english).map(key => [key, sourceGroupFor(key)])),
  };
  return { manifest, core: Object.fromEntries(Object.entries(english).filter(([key]) => groupFor(key) === 'core')) };
}

function writeMetadata(prefix, source) {
  const { manifest, core } = metadata(source);
  if (prefix === 'i18n') {
    let ref = JSON.parse(fs.readFileSync(path.join(prefix, 'locale-manifest.json'), 'utf8')).sourceRef;
    try { ref = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch {}
    if (!/^[a-f0-9]{40}$/.test(ref || '')) throw new Error('An immutable mobile source commit is required');
    manifest.sourceRef = ref;
  }
  fs.writeFileSync(path.join(prefix, 'locale-manifest.json'), JSON.stringify(manifest) + '\n');
  fs.writeFileSync(path.join(prefix, 'core-en.json'), JSON.stringify(core) + '\n');
  return manifest;
}

function writePacks(source, client, expectedVersion, sourcePolicyText = policyText, publishAs) {
  const { manifest } = metadata(source, sourcePolicyText);
  if (expectedVersion && manifest.version !== expectedVersion) throw new Error(`${client}: pinned language source does not match its manifest`);
  if (publishAs) manifest.version = publishAs;
  for (const { name, text } of source) {
    const packs = Object.fromEntries(groups.map(group => [group, {}]));
    for (const [key, value] of Object.entries(JSON.parse(text))) packs[manifest.groups[key] || 'features'][key] = value;
    const directory = path.join('public/locale-packs', client, manifest.version, name.slice(0, -5));
    fs.mkdirSync(directory, { recursive: true });
    for (const group of groups) fs.writeFileSync(path.join(directory, `${group}.json`), JSON.stringify(packs[group]));
  }
  console.log(`${client}: ${source.length} languages, version ${manifest.version}`);
  return manifest.version;
}

// The server answers 503 for a while when it is busy, so each try waits longer:
// 3, 6 and 12 seconds.
async function fetchText(url, headers = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) });
      if (!response.ok) throw Object.assign(new Error(`Language source HTTP ${response.status}`), { final: [401, 403, 404].includes(response.status) });
      return (await response.text()).replace(/\r\n/g, '\n');
    } catch (error) {
      if (attempt === 3 || error.final) throw error;
      await new Promise(done => setTimeout(done, 3000 * 2 ** attempt));
    }
  }
}

async function inParallel(items, run) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (next < items.length) {
      const index = next++;
      out[index] = await run(items[index]);
    }
  }));
  return out;
}

/** `fileUrl('i18n/locales/tr.json')` → a URL for that file at one fixed commit. */
async function mobileSourceFrom(fileUrl, headers = {}) {
  const manifest = JSON.parse(await fetchText(fileUrl('i18n/locale-manifest.json'), headers));
  const source = await inParallel(manifest.languages.map(lang => `${lang}.json`),
    async name => ({ name, text: await fetchText(fileUrl(`i18n/locales/${name}`), headers) }));
  source.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  if (!source.some(file => file.name === 'en.json')) throw new Error('Mobile language source has no English');
  for (const file of source) JSON.parse(file.text);
  const sourcePolicyText = await fetchText(fileUrl('scripts/locale-policy.json'), headers);
  return { source, version: manifest.version, sourcePolicyText };
}

const PUBLIC_COPY = 'https://github.com/Riftn/riftn-mobile.git';

/** All files of one commit in one download. Slower than one by one, but another server, so it works when that one is busy. */
function clonedMobileSource(ref) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'app-languages-'));
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', timeout: 180_000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  try {
    git('init', '-q');
    git('config', 'gc.auto', '0');
    git('remote', 'add', 'origin', PUBLIC_COPY);
    git('fetch', '-q', '--depth=1', '--filter=blob:none', 'origin', ref);
    git('checkout', '-q', ref, '--', 'i18n/locale-manifest.json', 'i18n/locales', 'scripts/locale-policy.json');
    return folderMobileSource(root);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
}

async function mobileSourceAt(ref) {
  let found;
  try {
    found = await mobileSourceFrom(file => `https://raw.githubusercontent.com/Riftn/riftn-mobile/${ref}/${file}`);
  } catch (error) {
    console.warn(`mobile: reading the files one by one did not work (${error.message}), taking them in one download`);
    found = clonedMobileSource(ref);
  }
  return { ...found, ref };
}

async function publicMobileSource() {
  const ref = execFileSync('git', ['ls-remote', PUBLIC_COPY, 'refs/heads/main'], { encoding: 'utf8', timeout: 30_000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }).slice(0, 40);
  if (!/^[a-f0-9]{40}$/.test(ref)) throw new Error('The public copy returned no mobile commit');
  return mobileSourceAt(ref);
}

// Every file is read from the one commit main points at. The repository is
// private, so this needs RIFTN_GIT_TOKEN (read access is enough). A build
// without one reads the public copy, which every app update is built from.
async function riftnGitMobileSource(branch = 'main') {
  const api = 'https://git.riftn.com/api/v1/repos/Riftn/riftn-mobile';
  const token = process.env.RIFTN_GIT_TOKEN;
  const headers = token ? { Authorization: `token ${token}` } : {};
  const head = JSON.parse(await fetchText(`${api}/branches/${encodeURIComponent(branch)}`, headers));
  const ref = head?.commit?.id;
  if (!/^[a-f0-9]{40}$/.test(ref || '')) throw new Error('Riftn Git returned no mobile commit');
  const source = await mobileSourceFrom(file => `${api}/raw/${file.split('/').map(encodeURIComponent).join('/')}?ref=${ref}`, headers);
  return { ...source, ref };
}

// The same app files copied into a folder (i18n/locale-manifest.json,
// i18n/locales/*.json, scripts/locale-policy.json), for builds that should
// not hold a git token: APP_LOCALES_DIR points at it.
function folderMobileSource(root) {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
  const manifest = JSON.parse(read('i18n/locale-manifest.json'));
  const source = manifest.languages.map(lang => ({ name: `${lang}.json`, text: read(`i18n/locales/${lang}.json`) }));
  source.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  if (!source.some(file => file.name === 'en.json')) throw new Error('Mobile language source has no English');
  for (const file of source) JSON.parse(file.text);
  return { source, version: manifest.version, sourcePolicyText: read('scripts/locale-policy.json'), ref: process.env.APP_LOCALES_REF || root };
}

const LIVE_ORIGIN = process.env.LOCALE_PACK_ORIGIN || 'https://riftn.com';
const VERSION = /^[a-f0-9]{16}$/;

// Keep what riftn.com serves now when this build cannot read the app's latest
// copy: a deploy must never take away packs an installed app update asks for.
async function keepLivePacks(skip) {
  const current = JSON.parse(await fetchText(`${LIVE_ORIGIN}/locale-packs/mobile/current.json`));
  // The few most recent are enough: older app updates have since been replaced.
  const versions = (current.versions || []).filter(version => VERSION.test(version) && !skip.has(version)).slice(0, 4);
  const languages = (current.languages || []).filter(lang => /^[a-z_]{2,8}$/.test(lang));
  if (!languages.includes('en')) throw new Error('Live pack list has no English');
  for (const version of versions) {
    await inParallel(languages.flatMap(lang => groups.map(group => [lang, group])), async ([lang, group]) => {
      const text = await fetchText(`${LIVE_ORIGIN}/locale-packs/mobile/${version}/${lang}/${group}.json`);
      JSON.parse(text);
      const directory = path.join('public/locale-packs/mobile', version, lang);
      fs.mkdirSync(directory, { recursive: true });
      fs.writeFileSync(path.join(directory, `${group}.json`), text);
    });
    console.log(`mobile: kept live packs ${version}`);
  }
  return versions;
}

/** Which mobile pack versions this build publishes, so the next build can keep them. */
function writeMobileCurrent(versions, languages) {
  fs.mkdirSync('public/locale-packs/mobile', { recursive: true });
  fs.writeFileSync('public/locale-packs/mobile/current.json',
    JSON.stringify({ versions: [...new Set(versions)], languages }) + '\n');
}

async function pinnedMobileSource() {
  const pin = JSON.parse(fs.readFileSync('scripts/mobile-locale-source.json', 'utf8'));
  if (!/^[a-f0-9]{40}$/.test(pin.ref)) throw new Error('An immutable mobile source commit is required');
  return mobileSourceAt(pin.ref);
}

const isWeb = fs.existsSync('src/i18n/locales');
const prefix = isWeb ? 'src/i18n' : 'i18n';
const source = localSource('.', prefix);
writeMetadata(prefix, source);
if (isWeb && !process.argv.includes('--metadata-only')) {
  writePacks(source, 'web');
  const mobileRoot = process.argv[2];
  if (mobileRoot) {
    const manifest = JSON.parse(fs.readFileSync(path.join(mobileRoot, 'i18n/locale-manifest.json'), 'utf8'));
    const sourcePolicyText = fs.readFileSync(path.join(mobileRoot, 'scripts/locale-policy.json'), 'utf8').replace(/\r\n/g, '\n');
    writePacks(localSource(mobileRoot, 'i18n'), 'mobile', manifest.version, sourcePolicyText);
  } else {
    const mobile = await pinnedMobileSource();
    const published = [writePacks(mobile.source, 'mobile', mobile.version, mobile.sourcePolicyText)];
    let languages = mobile.source.map(file => file.name.slice(0, -5));
    // The app asks riftn.com for the packs of the version its update carries.
    // The pin above only moves by hand, so every app update that changed copy
    // got 404s here and fell back to raw.githubusercontent.com, which many
    // networks (mainland China without a VPN) cannot reach: the app stayed in
    // English. Also publish the app's current main, best effort.
    try {
      const latest = process.env.APP_LOCALES_DIR ? folderMobileSource(process.env.APP_LOCALES_DIR)
        : process.env.RIFTN_GIT_TOKEN ? await riftnGitMobileSource() : await publicMobileSource();
      console.log(`mobile: latest language source ${latest.ref}`);
      // App updates rebuild their manifest on install, so they ask for the
      // version hashed from the copy itself, not the one committed in the
      // manifest (which goes stale between commits). Publish under both.
      const hashed = metadata(latest.source, latest.sourcePolicyText).manifest.version;
      for (const version of new Set([latest.version, hashed])) {
        if (version !== mobile.version) published.push(writePacks(latest.source, 'mobile', null, latest.sourcePolicyText, version));
      }
      languages = [...new Set([...languages, ...latest.source.map(file => file.name.slice(0, -5))])];
    } catch (error) {
      console.warn(`mobile: latest language packs unavailable (${error.message}); keeping the live ones`);
    }
    // Packs an earlier deploy published for app updates already out stay up.
    try {
      published.push(...await keepLivePacks(new Set(published)));
    } catch (error) {
      console.warn(`mobile: no live packs to keep (${error.message})`);
    }
    // Newest first; the pinned set is rebuilt every time, so it goes last.
    writeMobileCurrent([...published.slice(1), published[0]], languages);
  }
}
