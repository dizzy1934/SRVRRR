// Runtime Cache persists snapshots across server instances. Memory also keeps
// them available locally and when the remote cache is unavailable.
export const SNAPSHOT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export interface RuntimeStore {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown, options?: { ttl?: number }): Promise<unknown>;
}

export interface CachedResponse<T> {
  data: T;
  savedAt: Date;
  window?: string;
}

interface ReadOptions<T> {
  freshMs: number;
  window?: string;
  validate: (data: unknown) => data is T;
}

// Encode dates explicitly: JSON's Date.toJSON would otherwise lose their type.
function encode(value: unknown): unknown {
  if (value instanceof Date) return { $bayDate: value.toISOString() };
  if (Array.isArray(value)) return value.map(encode);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, encode(item)]));
  }
  return value;
}

function decode(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(decode);
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (typeof record.$bayDate === "string" && Object.keys(record).length === 1) {
      return new Date(record.$bayDate);
    }
    return Object.fromEntries(Object.entries(record).map(([key, item]) => [key, decode(item)]));
  }
  return value;
}

async function bounded<T>(operation: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("Cache timeout")), 200); }),
    ]);
  } finally { clearTimeout(timer); }
}

export class ResponseCache {
  private readonly entries = new Map<string, CachedResponse<unknown>>();
  constructor(private readonly runtime?: RuntimeStore) {}

  set<T>(key: string, data: T, window?: string): void {
    this.entries.delete(key);
    this.entries.set(key, { data, savedAt: new Date(), window });
    if (this.entries.size > 500) this.entries.delete(this.entries.keys().next().value!);
  }

  get<T>(key: string): CachedResponse<T> | null {
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (Date.now() - entry.savedAt.getTime() > SNAPSHOT_MAX_AGE_MS) {
      this.entries.delete(key);
      return null;
    }
    return entry as CachedResponse<T>;
  }

  async read<T>(key: string, options?: ReadOptions<T>): Promise<CachedResponse<T> | null> {
    let memory = this.get<T>(key);
    if (memory && options && !options.validate(memory.data)) memory = null;
    const fresh = (entry: CachedResponse<T>) => !options ||
      (Date.now() - entry.savedAt.getTime() < options.freshMs && entry.window === options.window);
    if (!this.runtime || (memory && fresh(memory))) return memory;
    try {
      const entry = decode(await bounded(this.runtime.get(`bay-explorer:v2:${key}`))) as CachedResponse<T> | null;
      if (!entry || !(entry.savedAt instanceof Date) || !Number.isFinite(entry.savedAt.getTime())) return memory;
      const age = Date.now() - entry.savedAt.getTime();
      if (age < 0 || age > SNAPSHOT_MAX_AGE_MS || !("data" in entry) ||
          (options && !options.validate(entry.data))) return memory;
      // A different server may have refreshed the shared snapshot while this
      // instance's local copy aged. Keep the best valid snapshot on outages.
      if (memory && !fresh(entry) && memory.savedAt > entry.savedAt) return memory;
      this.entries.set(key, entry);
      return entry;
    } catch { return memory; }
  }

  async write<T>(key: string, data: T, window?: string): Promise<void> {
    this.set(key, data, window);
    if (!this.runtime) return;
    try {
      await bounded(this.runtime.set(`bay-explorer:v2:${key}`, encode(this.get<T>(key)), {
        ttl: SNAPSHOT_MAX_AGE_MS / 1000,
      }));
    } catch { /* The memory snapshot is already saved. */ }
  }
}
