// Saved copies of recent successful responses (SFDS 7.1 "Cached Responses").
// Each entry keeps the original data, including its collection timestamps,
// plus the time it was saved. It lives in server memory, so it is lost when
// the server instance restarts; a database-backed version can replace it later
// without changing callers.

export interface CachedResponse<T> {
  data: T;
  savedAt: Date;
}

export class ResponseCache {
  private readonly entries = new Map<string, CachedResponse<unknown>>();

  set<T>(key: string, data: T): void {
    this.entries.set(key, { data, savedAt: new Date() });
  }

  get<T>(key: string): CachedResponse<T> | null {
    return (this.entries.get(key) as CachedResponse<T> | undefined) ?? null;
  }
}
