/**
 * A host's stage recording, kept on disk while the stage is on the air.
 *
 * The recorder's chunks used to live only in page memory until End was
 * pressed, so a refresh, a crashed tab or a closed laptop lid lost everything
 * recorded up to that point: the rejoined host started a fresh recorder and
 * its upload replaced the file. Each chunk is now also written here as it
 * arrives, and a host who comes back to the same stage picks the saved part
 * up again, so the upload is the whole stage.
 *
 * The second recorder writes a second, self-contained WebM stream after the
 * first. That is a shape the pipeline already handles: the seekable pass
 * carries the tail through and finalize-stage-recording joins the streams
 * into one file.
 *
 * Everything here is best effort. Storage refusing a write (private windows,
 * a full disk) must never cost the host the recording they would have had
 * anyway, so every call resolves quietly.
 */

const DB_NAME = 'riftn-stage-recording';
const CHUNKS = 'chunks';
const META = 'meta';

/** A saved part older than this belongs to a stage nobody is coming back to. */
export const SAVED_RECORDING_MAX_AGE_MS = 48 * 60 * 60 * 1000;

export interface StageRecordingWindow {
  start: number;
  end: number;
  kind: 'ai' | 'human';
  source: string;
  label: string;
}

export interface SavedStageRecordingMeta {
  spaceId: string;
  /** The recorder's own type; parts only join when it matches. */
  mimeType: string;
  /** Length of the audio saved so far, in milliseconds. */
  audioMs: number;
  timeline: StageRecordingWindow[];
  savedAt: number;
}

export interface SavedStageRecording extends SavedStageRecordingMeta {
  chunks: Blob[];
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') { resolve(null); return; }
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(CHUNKS)) {
          db.createObjectStore(CHUNKS, { keyPath: 'seq', autoIncrement: true }).createIndex('spaceId', 'spaceId');
        }
        if (!db.objectStoreNames.contains(META)) db.createObjectStore(META, { keyPath: 'spaceId' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function settled(tx: IDBTransaction): Promise<boolean> {
  return new Promise((resolve) => {
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => resolve(false);
    tx.onabort = () => resolve(false);
  });
}

function result<T>(request: IDBRequest<T>): Promise<T | null> {
  return new Promise((resolve) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

/** Save one recorder chunk and where the recording has got to. */
export async function saveRecordingChunk(
  chunk: Blob,
  meta: Omit<SavedStageRecordingMeta, 'savedAt'>,
): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction([CHUNKS, META], 'readwrite');
    tx.objectStore(CHUNKS).add({ spaceId: meta.spaceId, blob: chunk });
    tx.objectStore(META).put({ ...meta, savedAt: Date.now() });
    await settled(tx);
  } catch {
    // Best effort.
  }
}

/** What was saved for a stage, oldest chunk first. Null when there is nothing. */
export async function loadSavedRecording(spaceId: string): Promise<SavedStageRecording | null> {
  const db = await openDb();
  if (!db) return null;
  try {
    const tx = db.transaction([CHUNKS, META], 'readonly');
    // Both requests are placed before either is awaited, so the transaction
    // cannot close between them.
    const metaRequest = result(tx.objectStore(META).get(spaceId) as IDBRequest<SavedStageRecordingMeta | undefined>);
    const rowsRequest = result(
      tx.objectStore(CHUNKS).index('spaceId').getAll(spaceId) as IDBRequest<Array<{ seq: number; blob: Blob }>>,
    );
    const [meta, rows] = await Promise.all([metaRequest, rowsRequest]);
    if (!meta || !rows || rows.length === 0) return null;
    const chunks = rows
      .sort((a, b) => a.seq - b.seq)
      .map((row) => row.blob)
      .filter((blob): blob is Blob => blob instanceof Blob && blob.size > 0);
    if (chunks.length === 0) return null;
    return { ...meta, chunks };
  } catch {
    return null;
  }
}

/** Forget a stage's saved part: it was uploaded, or nobody will want it. */
export async function clearSavedRecording(spaceId: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    const tx = db.transaction([CHUNKS, META], 'readwrite');
    tx.objectStore(META).delete(spaceId);
    const index = tx.objectStore(CHUNKS).index('spaceId');
    const cursorRequest = index.openKeyCursor(IDBKeyRange.only(spaceId));
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;
      if (!cursor) return;
      tx.objectStore(CHUNKS).delete(cursor.primaryKey);
      cursor.continue();
    };
    await settled(tx);
  } catch {
    // Best effort.
  }
}

/** Every stage with a saved part on this device. */
export async function listSavedRecordings(): Promise<SavedStageRecordingMeta[]> {
  const db = await openDb();
  if (!db) return [];
  try {
    const tx = db.transaction([META], 'readonly');
    return (await result(tx.objectStore(META).getAll() as IDBRequest<SavedStageRecordingMeta[]>)) ?? [];
  } catch {
    return [];
  }
}

/** The lock a tab holds from the first chunk until its upload is over. */
export function stageRecordingLockName(spaceId: string): string {
  return `riftn-stage-recording:${spaceId}`;
}

/**
 * Hold a stage's recording lock until `release` is called.
 *
 * A second tab uses the lock to tell "this stage's recording was left behind"
 * from "another tab is recording or uploading it right now". Without Web Locks
 * there is no way to tell, and the caller treats the stage as busy.
 */
export function holdStageRecordingLock(spaceId: string): () => void {
  let release: () => void = () => {};
  try {
    const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
    if (!locks) return release;
    const held = new Promise<void>((resolve) => { release = resolve; });
    void locks.request(stageRecordingLockName(spaceId), () => held).catch(() => {});
  } catch {
    // No lock, no harm: recovery simply never runs against this stage.
  }
  return () => release();
}

/**
 * Run `work` only if no tab holds the stage's recording lock. Resolves false
 * when the stage is busy or Web Locks are unavailable.
 */
export async function withFreeStageRecording(spaceId: string, work: () => Promise<void>): Promise<boolean> {
  try {
    const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
    if (!locks) return false;
    return await locks.request(stageRecordingLockName(spaceId), { ifAvailable: true }, async (lock) => {
      if (!lock) return false;
      await work();
      return true;
    });
  } catch {
    return false;
  }
}
