const DB_NAME = 'riftn-telegram-consolidator-v2';
const DB_VERSION = 1;

const memberKey = (destination, userId) => `${destination}:${userId}`;
const sourceKey = (destination, source) => `${destination}:${source}`;
const text = (value) => value == null ? '' : String(value);
const decimal = (value) => value == null || value === '' ? null : String(value);
const positiveLimit = (value, fallback) => {
  if (value == null) return fallback;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.floor(number) : fallback;
};

function requestPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionPromise(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error || new Error('IndexedDB transaction aborted'));
  });
}

async function inTransaction(db, stores, mode, operation) {
  const transaction = db.transaction(stores, mode);
  const completed = transactionPromise(transaction);
  try {
    const result = await operation(transaction);
    await completed;
    return result;
  } catch (error) {
    try {
      transaction.abort();
    } catch {
      // It may already have completed or aborted because of the original error.
    }
    try {
      await completed;
    } catch {
      // Preserve the operation's more useful error.
    }
    throw error;
  }
}

// Visitors may asynchronously write through their cursor. Advancing only after
// the visitor finishes keeps reads and writes in the same active transaction.
async function walkCursor(index, range, direction, visitor) {
  return new Promise((resolve, reject) => {
    const request = index.openCursor(range, direction);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        resolve();
        return;
      }
      Promise.resolve(visitor(cursor)).then((result) => {
        if (result === false) resolve();
        else cursor.continue();
      }, reject);
    };
  });
}

function userFields(user, existing) {
  return {
    id: String(user.id),
    // Some pages omit hashes even when an earlier page supplied one.
    accessHash: decimal(user.accessHash) || (existing && existing.accessHash) || null,
    username: text(user.username),
    firstName: text(user.firstName),
    lastName: text(user.lastName),
    bot: Boolean(user.bot),
  };
}

function initialStatus(user, actor, accessHash) {
  if (actor != null && String(user.id) === String(actor)) return 'already_member';
  if (user.bot) return 'bot';
  return accessHash ? 'pending' : 'unavailable';
}

function eventRange(destination, since = 0) {
  return IDBKeyRange.bound([destination, since], [destination, Infinity]);
}

function accountEventRange(actor, since = 0) {
  return IDBKeyRange.bound([actor, since], [actor, Infinity]);
}

export async function openStore() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains('runs')) {
        db.createObjectStore('runs', { keyPath: 'destination' });
      }

      if (!db.objectStoreNames.contains('sources')) {
        const sources = db.createObjectStore('sources', { keyPath: 'key' });
        sources.createIndex('destination', 'destination', { unique: false });
      }

      if (!db.objectStoreNames.contains('members')) {
        const members = db.createObjectStore('members', { keyPath: 'key' });
        members.createIndex('destination', 'destination', { unique: false });
        members.createIndex('destinationStatus', ['destination', 'status'], { unique: false });
      }

      if (!db.objectStoreNames.contains('accounts')) {
        db.createObjectStore('accounts', { keyPath: 'actor' });
      }

      if (!db.objectStoreNames.contains('events')) {
        const events = db.createObjectStore('events', { keyPath: 'id', autoIncrement: true });
        events.createIndex('destinationTime', ['destination', 'time'], { unique: false });
        events.createIndex('accountTime', ['account', 'time'], { unique: false });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      // Do not prevent a later clearStore() or schema upgrade in another tab.
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('IndexedDB open was blocked by another connection'));
  });
}

export async function closeStore(db) {
  db.close();
}

export async function clearStore() {
  await requestPromise(indexedDB.deleteDatabase(DB_NAME));
}

export async function listRuns(db) {
  return requestPromise(db.transaction('runs').objectStore('runs').getAll());
}

export async function bindRun(db, { destination, actor, title, handle }) {
  return inTransaction(db, ['runs'], 'readwrite', async (transaction) => {
    const store = transaction.objectStore('runs');
    const existing = await requestPromise(store.get(destination));
    if (existing && String(existing.actor) !== String(actor)) {
      throw new Error(`Destination ${destination} is already bound to a different actor`);
    }
    const run = {
      ...(existing || {}),
      destination: String(destination),
      actor: String(actor),
      title: text(title),
      handle: text(handle),
    };
    await requestPromise(store.put(run));
    return run;
  });
}

export async function upsertSource(db, { destination, source, handle, title }, rescan = false) {
  return inTransaction(db, ['sources'], 'readwrite', async (transaction) => {
    const store = transaction.objectStore('sources');
    const key = sourceKey(destination, source);
    const existing = await requestPromise(store.get(key));
    const record = {
      ...(existing || {}),
      key,
      destination: String(destination),
      source: String(source),
      handle: text(handle),
      title: text(title),
      nextOffset: existing && !rescan ? existing.nextOffset : 0,
      completed: existing && !rescan ? Boolean(existing.completed) : false,
    };
    await requestPromise(store.put(record));
    return record;
  });
}

export async function reconcileSources(db, destination, configuredIds) {
  const configured = new Set([...configuredIds].map(String));
  return inTransaction(db, ['sources', 'members'], 'readwrite', async (transaction) => {
    const sourceStore = transaction.objectStore('sources');
    const existingSources = await requestPromise(sourceStore.index('destination').getAll(IDBKeyRange.only(destination)));
    for (const source of existingSources) {
      if (!configured.has(String(source.source))) await requestPromise(sourceStore.delete(source.key));
    }
    const memberStore = transaction.objectStore('members');
    const members = await requestPromise(memberStore.index('destination').getAll(IDBKeyRange.only(destination)));
    for (const member of members) {
      const retained = (member.sources || []).filter(source => configured.has(String(source)));
      if (retained.length === (member.sources || []).length) continue;
      member.sources = retained;
      if (!retained.length && member.status === 'pending') member.status = 'unavailable';
      await requestPromise(memberStore.put(member));
    }
  });
}

export async function getSource(db, destination, source) {
  return requestPromise(db.transaction('sources').objectStore('sources').get(sourceKey(destination, source)));
}

export async function listSources(db, destination) {
  return requestPromise(
    db.transaction('sources').objectStore('sources').index('destination').getAll(IDBKeyRange.only(destination)),
  );
}

export async function saveParticipantPage(db, destination, source, users, nextOffset, completed) {
  return inTransaction(db, ['runs', 'sources', 'members'], 'readwrite', async (transaction) => {
    const run = await requestPromise(transaction.objectStore('runs').get(destination));
    const sourceStore = transaction.objectStore('sources');
    const key = sourceKey(destination, source);
    const sourceRecord = await requestPromise(sourceStore.get(key));
    if (!sourceRecord) throw new Error(`Source is not registered: ${key}`);

    const memberStore = transaction.objectStore('members');
    for (const user of users) {
      const id = String(user.id);
      const keyForMember = memberKey(destination, id);
      const existing = await requestPromise(memberStore.get(keyForMember));
      const fields = userFields(user, existing);
      let status = initialStatus(user, run && run.actor, fields.accessHash);

      if (existing) {
        // A later page must not resurrect completed work or lose another
        // source's membership. The one recovery case is a newly usable hash.
        if (existing.status === 'added') status = 'added';
        else if (run && run.actor != null && id === String(run.actor)) status = 'already_member';
        else if (existing.status === 'unavailable' && fields.accessHash) status = 'pending';
        else status = existing.status;
      }

      const sources = new Set(Array.isArray(existing && existing.sources) ? existing.sources : []);
      sources.add(String(source));
      await requestPromise(memberStore.put({
        ...(existing || {}),
        ...fields,
        key: keyForMember,
        destination: String(destination),
        userId: id,
        status,
        sources: [...sources],
        attempts: existing && Number.isFinite(existing.attempts) ? existing.attempts : 0,
      }));
    }

    // Cursor and members commit together: a crash cannot skip a page whose
    // users were not saved, or replay a cursor that was never persisted.
    const nextSource = { ...sourceRecord, nextOffset, completed: Boolean(completed) };
    await requestPromise(sourceStore.put(nextSource));
    return nextSource;
  });
}

export async function markExisting(db, destination, users) {
  return inTransaction(db, ['members'], 'readwrite', async (transaction) => {
    const store = transaction.objectStore('members');
    let count = 0;
    for (const user of users) {
      const id = String(user.id);
      const key = memberKey(destination, id);
      const existing = await requestPromise(store.get(key));
      await requestPromise(store.put({
        ...(existing || {}),
        ...userFields(user, existing),
        key,
        destination: String(destination),
        userId: id,
        sources: existing?.sources || [],
        attempts: existing?.attempts || 0,
        status: existing?.status === 'added' ? 'added' : 'already_member',
      }));
      count += 1;
    }
    return count;
  });
}

export async function destinationIndexed(db, destination) {
  const run = await requestPromise(db.transaction('runs').objectStore('runs').get(destination));
  return Boolean(run && run.destinationIndexed);
}

export async function markDestinationIndexed(db, destination) {
  return inTransaction(db, ['runs'], 'readwrite', async (transaction) => {
    const store = transaction.objectStore('runs');
    const run = await requestPromise(store.get(destination));
    if (!run) throw new Error(`Run is not bound: ${destination}`);
    run.destinationIndexed = true;
    await requestPromise(store.put(run));
  });
}

export async function pending(db, destination, limit) {
  const maximum = positiveLimit(limit, Infinity);
  if (maximum === 0) return [];
  const result = [];
  const index = db.transaction('members').objectStore('members').index('destinationStatus');
  await walkCursor(index, IDBKeyRange.only([destination, 'pending']), 'next', (cursor) => {
    if ((cursor.value.sources || []).length && cursor.value.accessHash) result.push(cursor.value);
    return result.length < maximum;
  });
  return result;
}

export async function markAdding(db, destination, userId) {
  return inTransaction(db, ['members'], 'readwrite', async (transaction) => {
    const store = transaction.objectStore('members');
    const key = memberKey(destination, userId);
    const member = await requestPromise(store.get(key));
    if (!member || member.status !== 'pending') return false;
    member.status = 'adding';
    await requestPromise(store.put(member));
    return true;
  });
}

export async function recoverAdding(db, destination) {
  // The caller holds the destination's Web Lock, so no live worker can own an
  // "adding" record while interrupted attempts are returned to the queue.
  let recovered = 0;
  await inTransaction(db, ['members'], 'readwrite', async (transaction) => {
    const index = transaction.objectStore('members').index('destinationStatus');
    await walkCursor(index, IDBKeyRange.only([destination, 'adding']), 'next', async (cursor) => {
      const member = cursor.value;
      member.status = 'pending';
      await requestPromise(cursor.update(member));
      recovered += 1;
    });
  });
  return recovered;
}

export async function recordAttempt(db, destination, userId, status, error) {
  return inTransaction(db, ['runs', 'members', 'events'], 'readwrite', async (transaction) => {
    const run = await requestPromise(transaction.objectStore('runs').get(destination));
    const store = transaction.objectStore('members');
    const key = memberKey(destination, userId);
    const member = await requestPromise(store.get(key));
    if (member) {
      member.status = status;
      member.attempts = (Number.isFinite(member.attempts) ? member.attempts : 0) + 1;
      member.lastError = error == null ? '' : text(error.message || error);
      await requestPromise(store.put(member));
    }
    const event = {
      destination: String(destination),
      account: String(run.actor),
      userId: String(userId),
      status: text(status),
      error: error == null ? '' : text(error.message || error),
      time: Date.now(),
    };
    await requestPromise(transaction.objectStore('events').add(event));
  });
}

export async function attemptsToday(db, actor) {
  const index = db.transaction('events').objectStore('events').index('accountTime');
  return requestPromise(index.count(accountEventRange(String(actor), Date.now() - 24 * 60 * 60 * 1000)));
}

export async function retryFailed(db, destination) {
  let retried = 0;
  await inTransaction(db, ['members'], 'readwrite', async (transaction) => {
    const index = transaction.objectStore('members').index('destinationStatus');
    await walkCursor(index, IDBKeyRange.only([destination, 'failed']), 'next', async (cursor) => {
      const member = cursor.value;
      member.status = 'pending';
      await requestPromise(cursor.update(member));
      retried += 1;
    });
  });
  return retried;
}

export async function setNotBefore(db, actor, value) {
  return inTransaction(db, ['accounts'], 'readwrite', async (transaction) => {
    const accounts = transaction.objectStore('accounts');
    const account = (await requestPromise(accounts.get(String(actor)))) || { actor: String(actor) };
    account.notBefore = Number(value) || 0;
    await requestPromise(accounts.put(account));
  });
}

export async function notBefore(db, actor) {
  const account = await requestPromise(db.transaction('accounts').objectStore('accounts').get(String(actor)));
  return account && Number.isFinite(account.notBefore) ? account.notBefore : 0;
}

export async function counts(db, destination) {
  const result = {
    pending: 0,
    adding: 0,
    already_member: 0,
    added: 0,
    bot: 0,
    unavailable: 0,
    failed: 0,
  };
  const index = db.transaction('members').objectStore('members').index('destination');
  await walkCursor(index, IDBKeyRange.only(destination), 'next', (cursor) => {
    const status = text(cursor.value.status);
    result[status] = (result[status] || 0) + 1;
  });
  return result;
}

export async function recentEvents(db, destination, limit = 50) {
  const maximum = positiveLimit(limit, 50);
  if (maximum === 0) return [];
  const result = [];
  const index = db.transaction('events').objectStore('events').index('destinationTime');
  await walkCursor(index, eventRange(destination), 'prev', (cursor) => {
    result.push(cursor.value);
    return result.length < maximum;
  });
  return result;
}

export async function allMembers(db, destination) {
  return requestPromise(
    db.transaction('members').objectStore('members').index('destination').getAll(IDBKeyRange.only(destination)),
  );
}

export function spreadsheetText(value) {
  const valueText = text(value);
  return /^[=+\-@]/.test(valueText.trimStart()) ? `'${valueText}` : valueText;
}
