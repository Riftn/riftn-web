import { buildCsv, classifyError, groupReference, missingInviteeStatus, sourceList } from './consolidator-core.js';
import * as store from './consolidator-store.js';

const CREDENTIALS_KEY = 'riftn-member-consolidator-credentials';
const SESSION_NAME = 'riftn-member-consolidator';
const PAGE_SIZE = 200;
const RUN_LOCK = 'riftn-member-consolidator-run';
const $ = (id) => document.getElementById(id);

let db;
let client;
let actorId;
let destination;
let sources = new Map();
let busy = false;
let telegram;

async function library() {
  telegram ??= await import('./vendor/teleproto.mjs');
  return telegram;
}

function notify(message) {
  $('status').textContent = message;
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => { $('status').textContent = ''; }, 8000);
}

function progress(message) {
  $('tg-progress').textContent = message;
}

function configFromForm() {
  const apiId = Number($('tg-api-id').value);
  const apiHash = $('tg-api-hash').value.trim();
  const phone = $('tg-phone').value.trim();
  if (!Number.isSafeInteger(apiId) || apiId <= 0 || !apiHash || !phone.startsWith('+')) {
    throw new Error('Enter a valid API ID, API hash and phone number with country code.');
  }
  const config = {
    apiId,
    apiHash,
    phone,
    destination: groupReference($('tg-destination').value),
    sources: sourceList($('tg-sources').value),
    delay: Number($('tg-delay').value),
    daily: Number($('tg-daily').value),
    limit: Number($('tg-limit').value),
  };
  if (config.delay < 5 || config.delay > 3600) throw new Error('Use 5–3600 seconds between invitations.');
  if (!Number.isSafeInteger(config.daily) || config.daily < 1 || config.daily > 10000) throw new Error('Daily limit must be 1–10000.');
  if (!Number.isSafeInteger(config.limit) || config.limit < 1 || config.limit > 1000) throw new Error('Attempts per run must be 1–1000.');
  if (config.sources.some(source => source.toLowerCase() === config.destination.toLowerCase())) {
    throw new Error('Destination cannot also be a source.');
  }
  localStorage.setItem(CREDENTIALS_KEY, JSON.stringify(config));
  return config;
}

function loadConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem(CREDENTIALS_KEY) || 'null');
    if (!saved) return;
    $('tg-api-id').value = saved.apiId || '';
    $('tg-api-hash').value = saved.apiHash || '';
    $('tg-phone').value = saved.phone || '';
    $('tg-destination').value = saved.destination || '';
    $('tg-sources').value = (saved.sources || []).join('\n');
    $('tg-delay').value = saved.delay || 45;
    $('tg-daily').value = saved.daily || 40;
    $('tg-limit').value = saved.limit || 25;
  } catch {
    localStorage.removeItem(CREDENTIALS_KEY);
  }
}

function askSecret(title, description, secret = true) {
  return new Promise((resolve, reject) => {
    const dialog = $('tg-secret-dialog');
    const form = $('tg-secret-form');
    const input = $('tg-secret-value');
    $('tg-secret-title').textContent = title;
    $('tg-secret-description').textContent = description;
    input.value = '';
    input.type = secret ? 'password' : 'text';
    const cancel = () => {
      cleanup();
      reject(new Error('Telegram sign-in was cancelled.'));
    };
    const submit = (event) => {
      event.preventDefault();
      const value = input.value;
      cleanup();
      resolve(value);
    };
    const cleanup = () => {
      form.removeEventListener('submit', submit);
      $('tg-secret-cancel').removeEventListener('click', cancel);
      dialog.removeEventListener('cancel', cancel);
      dialog.close();
      input.value = '';
    };
    form.addEventListener('submit', submit);
    $('tg-secret-cancel').addEventListener('click', cancel);
    dialog.addEventListener('cancel', cancel);
    dialog.showModal();
    input.focus();
  });
}

async function ensureClient() {
  if (client) return;
  const config = configFromForm();
  const { TelegramClient, sessions } = await library();
  client = new TelegramClient(new sessions.StoreSession(SESSION_NAME), config.apiId, config.apiHash, {
    connectionRetries: 3,
    requestRetries: 2,
    floodSleepThreshold: 0,
    catchUp: false,
  });
  client.setLogLevel('warn');
  try {
    await client.start({
    phoneNumber: async () => config.phone,
    phoneCode: async () => askSecret('Telegram login code', 'Enter the code Telegram sent to your account. It is used once and never saved.'),
    password: async (hint) => askSecret('Telegram 2FA', `Enter your two-factor password${hint ? ` (hint: ${hint})` : ''}. It is never saved.`),
    emailAddress: async () => askSecret('Login email', 'Telegram requested your login email address.', false),
    emailVerification: async () => ({ code: await askSecret('Email verification', 'Enter the verification code Telegram emailed you.') }),
    reCaptchaCallback: async () => askSecret('Telegram verification', 'Telegram requested a reCAPTCHA token. Complete the challenge and paste the resulting token.', false),
    onError: async (error) => {
      progress(error.message || 'Telegram sign-in failed.');
      return false;
    },
    });
  } catch (error) {
    await client.disconnect();
    client = undefined;
    throw error;
  }
  const me = await client.getMe();
  if (me.bot) {
    await client.disconnect();
    client = undefined;
    throw new Error('Use a Telegram user account, not a bot; bots cannot enumerate and add group members.');
  }
  actorId = String(me.id);
}

async function prepareGroups() {
  const config = configFromForm();
  const { Api } = await library();
  destination = await client.getEntity(config.destination);
  if (!(destination instanceof Api.Channel) || !destination.megagroup) {
    throw new Error('Destination must be a Telegram supergroup, not a broadcast channel or basic group.');
  }
  const permissions = await client.getPermissions(destination, 'me');
  if (!permissions?.isAdmin || !permissions.inviteUsers) {
    throw new Error('The signed-in account must be a destination admin with Add members permission.');
  }
  await store.bindRun(db, {
    destination: String(destination.id), actor: actorId,
    title: destination.title || String(destination.id), handle: destination.username,
  });
  sources = new Map();
  for (const reference of config.sources) {
    const source = await client.getEntity(reference);
    if (!(source instanceof Api.Channel) || !source.megagroup || !source.username) {
      throw new Error(`${reference} is not a public Telegram supergroup.`);
    }
    if (String(source.id) === String(destination.id)) throw new Error('Destination cannot also be a source.');
    sources.set(String(source.id), source);
    await store.upsertSource(db, {
      destination: String(destination.id), source: String(source.id),
      handle: '@' + source.username, title: source.title || String(source.id),
    });
  }
}

async function participantPage(entity, offset) {
  const { Api } = await library();
  const response = await client.invoke(new Api.channels.GetParticipants({
    channel: entity,
    filter: new Api.ChannelParticipantsSearch({ q: '' }),
    offset,
    limit: PAGE_SIZE,
    hash: 0,
  }));
  const byId = new Map(response.users.map(user => [String(user.id), user]));
  const users = [];
  for (const participant of response.participants) {
    if (participant instanceof Api.ChannelParticipantLeft) continue;
    let userId;
    if (participant instanceof Api.ChannelParticipantBanned) {
      if (!(participant.peer instanceof Api.PeerUser)) continue;
      userId = String(participant.peer.userId);
    } else {
      userId = String(participant.userId);
    }
    const user = byId.get(userId);
    if (user) users.push(user);
  }
  return { users, rawCount: response.participants.length };
}

async function indexDestination(refresh = false) {
  const id = String(destination.id);
  if (!refresh && await store.destinationIndexed(db, id)) return;
  let offset = 0;
  let total = 0;
  while (true) {
    const page = await participantPage(destination, offset);
    total += await store.markExisting(db, id, page.users);
    offset += page.rawCount;
    if (!page.rawCount) break;
  }
  await store.markDestinationIndexed(db, id);
  progress(`${total} existing destination members indexed.`);
}

async function scanSources() {
  await indexDestination();
  const { Api } = await library();
  for (const [sourceId, source] of sources) {
    let row = await store.getSource(db, String(destination.id), sourceId);
    if (row.completed) {
      progress(`@${source.username}: already scanned.`);
      continue;
    }
    if (source.left) await client.invoke(new Api.channels.JoinChannel({ channel: source }));
    let offset = row.nextOffset;
    while (true) {
      const page = await participantPage(source, offset);
      const nextOffset = offset + page.rawCount;
      const completed = page.rawCount === 0;
      await store.saveParticipantPage(db, String(destination.id), sourceId, page.users, nextOffset, completed);
      offset = nextOffset;
      progress(`@${source.username}: ${offset} records read.`);
      if (completed) break;
    }
  }
}

const sleep = (seconds) => new Promise(resolve => setTimeout(resolve, seconds * 1000));

async function waitBeforeInvitation() {
  const id = String(destination.id);
  const resumeAt = await store.notBefore(db, id);
  const delay = Math.max(0, resumeAt - Math.floor(Date.now() / 1000));
  if (!delay) return false;
  const config = configFromForm();
  if (delay > Math.max(300, config.delay + 15)) {
    progress(`Paused by Telegram until ${new Date(resumeAt * 1000).toLocaleString()}.`);
    return true;
  }
  progress(`Waiting ${delay} seconds before the next invitation.`);
  await sleep(delay);
  await store.setNotBefore(db, id, 0);
  return false;
}

async function addPending() {
  await indexDestination(true);
  if (await waitBeforeInvitation()) return;
  const config = configFromForm();
  const destinationId = String(destination.id);
  const used = await store.attemptsToday(db, destinationId);
  const allowance = Math.max(0, config.daily - used);
  const count = Math.min(config.limit, allowance);
  if (!count) {
    progress(`Daily limit reached: ${config.daily} attempts in the last 24 hours.`);
    return;
  }
  const pending = await store.pending(db, destinationId, count);
  if (!pending.length) {
    progress('No pending members to add.');
    return;
  }
  if (!window.confirm(`Attempt to add ${pending.length} people to ${destination.title}? Telegram will skip people whose privacy or account settings do not permit it.`)) return;
  const { Api } = await library();
  for (let index = 0; index < pending.length; index++) {
    const member = pending[index];
    if (!await store.markAdding(db, destinationId, member.userId)) continue;
    try {
      const result = await client.invoke(new Api.channels.InviteToChannel({
        channel: destination,
        users: [new Api.InputUser({ userId: BigInt(member.userId), accessHash: BigInt(member.accessHash) })],
      }));
      const missing = missingInviteeStatus(result, member.userId);
      const status = missing || 'added';
      await store.recordAttempt(db, destinationId, member.userId, status, status === 'added' ? null : 'Telegram did not directly add this user');
      progress(`${index + 1}/${pending.length}: ${member.userId} — ${status}`);
    } catch (error) {
      const outcome = classifyError(error);
      await store.recordAttempt(db, destinationId, member.userId, outcome.status, String(error.errorMessage || error.message).slice(0, 300));
      progress(`${index + 1}/${pending.length}: ${member.userId} — ${outcome.status}`);
      if (outcome.destinationError) throw new Error('Destination or operator account cannot add members right now.');
      if (outcome.stop) {
        const resumeAt = Math.floor(Date.now() / 1000) + outcome.waitSeconds;
        await store.setNotBefore(db, destinationId, resumeAt);
        if (outcome.waitSeconds > 300) {
          progress(`Paused until ${new Date(resumeAt * 1000).toLocaleString()}.`);
          return;
        }
        await sleep(outcome.waitSeconds);
        await store.setNotBefore(db, destinationId, 0);
      }
    }
    const delay = config.delay + Math.random() * 15;
    await store.setNotBefore(db, destinationId, Math.floor(Date.now() / 1000 + delay));
    if (index + 1 < pending.length) {
      await sleep(delay);
      await store.setNotBefore(db, destinationId, 0);
    }
  }
}

async function render() {
  if (!db) return;
  const runs = await store.listRuns(db);
  const run = runs[0];
  if (!run) {
    $('tg-export').disabled = true;
    $('tg-add').disabled = true;
    return;
  }
  const counts = await store.counts(db, run.destination);
  const discovered = Object.values(counts).reduce((sum, count) => sum + count, 0);
  const pending = counts.pending || 0;
  const added = counts.added || 0;
  const skipped = discovered - pending - added;
  $('tg-discovered').textContent = discovered.toLocaleString();
  $('tg-pending').textContent = pending.toLocaleString();
  $('tg-added').textContent = added.toLocaleString();
  $('tg-skipped').textContent = skipped.toLocaleString();
  $('tg-export').disabled = discovered === 0;
  $('tg-add').disabled = busy || pending === 0;
  const events = await store.recentEvents(db, run.destination, 30);
  const list = $('tg-outcomes');
  list.replaceChildren();
  for (const event of events) {
    const row = document.createElement('div');
    row.className = 'row';
    const text = document.createElement('p');
    text.textContent = `${event.userId} — ${event.status} · ${new Date(event.time).toLocaleString()}`;
    row.append(text);
    list.append(row);
  }
}

async function run(action) {
  if (busy) return;
  busy = true;
  $('tg-scan').disabled = true;
  $('tg-add').disabled = true;
  try {
    const locked = () => (async () => {
      db = await store.openStore();
      await ensureClient();
      await prepareGroups();
      await store.recoverAdding(db, String(destination.id));
      await scanSources();
      if (action === 'add') await addPending();
      await render();
      progress(action === 'add' ? 'Invitation run finished.' : 'Member scan finished.');
    })();
    if (navigator.locks?.request) await navigator.locks.request(RUN_LOCK, { mode: 'exclusive' }, locked);
    else await locked();
  } catch (error) {
    console.error(error);
    progress(error.message || 'Telegram operation failed.');
    notify(error.message || 'Telegram operation failed.');
  } finally {
    busy = false;
    $('tg-scan').disabled = false;
    await render();
  }
}

async function reset() {
  if (!window.confirm('Forget the Telegram login, API credentials and all saved member outcomes in this browser?')) return;
  try {
    if (client) await client.logOut();
  } catch {
    // Local data is still removed if Telegram cannot be reached.
  }
  localStorage.removeItem(CREDENTIALS_KEY);
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(SESSION_NAME)) localStorage.removeItem(key);
  }
  if (db) db.close();
  await store.clearStore();
  location.reload();
}

export function initConsolidator() {
  loadConfig();
  $('consolidator-form').addEventListener('submit', (event) => {
    event.preventDefault();
    run('scan');
  });
  $('tg-add').addEventListener('click', () => run('add'));
  $('tg-reset').addEventListener('click', reset);
  $('tg-export').addEventListener('click', async () => {
    if (!db) return;
    const [run] = await store.listRuns(db);
    if (!run) return;
    const members = await store.allMembers(db, run.destination);
    const blob = new Blob([buildCsv(members)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `telegram-members-${run.destination}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  (async () => {
    db = await store.openStore();
    await render();
  })().catch(error => progress(error.message));
}
