/**
 * Cloud Usage Tracker
 * ===================
 * Tracks Supabase REST queries, edge function invocations, and realtime subscriptions
 * to help monitor and optimize cloud spend.
 * 
 * Data is stored in localStorage and displayed in the Command Centre.
 */

export interface UsageEntry {
  type: 'rest' | 'edge_function' | 'realtime' | 'storage';
  target: string; // table name or function name
  method: string; // GET, POST, INSERT, etc.
  timestamp: number;
  durationMs?: number;
  status?: number;
  error?: boolean;
}

export interface UsageSummary {
  totalRequests: number;
  restQueries: number;
  edgeFunctionCalls: number;
  realtimeEvents: number;
  storageOps: number;
  errors: number;
  topTargets: Array<{ target: string; count: number; type: string }>;
  requestsPerMinute: number;
  entries: UsageEntry[];
}

const STORAGE_KEY = 'cloud_usage_log';
const MAX_ENTRIES = 2000;

let entries: UsageEntry[] = [];
let initialized = false;

function loadFromStorage(): void {
  if (initialized) return;
  initialized = true;
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored) as UsageEntry[];
      // Only keep last 24 hours
      const cutoff = Date.now() - 24 * 60 * 60 * 1000;
      entries = parsed.filter(e => e.timestamp > cutoff);
    }
  } catch {
    entries = [];
  }
}

function saveToStorage(): void {
  try {
    // Trim to max entries
    if (entries.length > MAX_ENTRIES) {
      entries = entries.slice(-MAX_ENTRIES);
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Storage full, trim aggressively
    entries = entries.slice(-500);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    } catch { /* give up */ }
  }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;

export function trackUsage(entry: Omit<UsageEntry, 'timestamp'>): void {
  loadFromStorage();
  entries.push({ ...entry, timestamp: Date.now() });
  
  // Debounce saves
  if (!saveTimer) {
    saveTimer = setTimeout(() => {
      saveToStorage();
      saveTimer = null;
    }, 5000);
  }
}

