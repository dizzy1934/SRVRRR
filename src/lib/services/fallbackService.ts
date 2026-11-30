import { formatPacific } from "../formatTime";
import { CachedResponse, ResponseCache } from "../repositories/responseCache";
import { ApiFault, DataResult } from "../types";

// What each provider supplies, in plain words for the visitor.
const PROVIDER_LABELS: Record<string, string> = {
  USGS: "Water quality data",
  iNaturalist: "Wildlife data",
  NatureServe: "Conservation status data",
};

// What the visitor ended up seeing after a failure.
export type FallbackOutcome = "saved" | "none" | "partial";

export interface HandleOptions {
  module?: string; // which module failed, e.g. "M2"
  cacheKey?: string; // where a saved copy of this request would be stored
  saved?: CachedResponse<unknown> | null;
}

export const FRESH_MS = {
  latest: 2 * 60_000,
  trends: 60 * 60_000,
  sightings: 30 * 60_000,
  ranks: 24 * 60 * 60_000,
};

interface LoadOptions<T> {
  freshMs: number;
  window?: string;
  module: string;
  provider: string;
  resource: string;
  empty: T;
  validate: (data: unknown) => data is T;
  load: () => Promise<T>;
}

export class FallbackService {
  private readonly cache: ResponseCache;
  private readonly pending = new Map<string, Promise<DataResult<unknown>>>();

  constructor(cache: ResponseCache = new ResponseCache()) {
    this.cache = cache;
  }

  // Called by a service after every successful request, so there is something
  // to show later if the provider fails.
  remember<T>(cacheKey: string, data: T): void {
    this.cache.set(cacheKey, data);
  }

  // Coalesce the whole read/load/write operation, including remote cache misses.
  load<T>(key: string, options: LoadOptions<T>): Promise<DataResult<T>> {
    const pendingKey = `${key}:${options.window ?? ""}`;
    const pending = this.pending.get(pendingKey);
    if (pending) return pending as Promise<DataResult<T>>;
    const request = this.loadOnce(key, options).finally(() => this.pending.delete(pendingKey));
    this.pending.set(pendingKey, request);
    return request;
  }

  private async loadOnce<T>(key: string, options: LoadOptions<T>): Promise<DataResult<T>> {
    let saved: CachedResponse<T> | null = null;
    try { saved = await this.cache.read<T>(key, options); } catch { /* Continue to the provider. */ }
    if (saved && !options.validate(saved.data)) saved = null;
    const age = saved ? Date.now() - saved.savedAt.getTime() : Infinity;
    if (saved && age >= 0 && age < options.freshMs && saved.window === options.window) {
      return { data: saved.data, isFallback: false, retrievedAt: saved.savedAt, message: null };
    }
    try {
      const data = await options.load();
      if (!options.validate(data)) throw new ApiFault({ ...options, kind: "malformed" });
      const retrievedAt = new Date();
      try { await this.cache.write(key, data, options.window); } catch { /* A cache fault must not hide live data. */ }
      return { data, isFallback: false, retrievedAt, message: null };
    } catch (fault) {
      if (!(fault instanceof ApiFault)) throw fault;
      return this.handle(fault, options.empty, { module: options.module, saved });
    }
  }

  handle<T>(fault: ApiFault, emptyData: T, options: HandleOptions = {}): DataResult<T> {
    // 1. Look for a saved copy. If the lookup itself fails, treat it as "none".
    let saved = (options.saved as CachedResponse<T> | null | undefined) ?? null;
    if (!("saved" in options) && options.cacheKey !== undefined) {
      try {
        saved = this.cache.get<T>(options.cacheKey);
      } catch {
        saved = null;
      }
    }

    // 2. Log the failure and what the visitor will see instead
    this.logFailure(fault, saved ? "saved" : "none", options.module);

    // 3. Saved data keeps its original timestamps and carries a warning
    if (saved !== null) {
      return {
        data: saved.data,
        isFallback: true,
        retrievedAt: saved.savedAt,
        message: `${this.labelFor(fault)} is temporarily unavailable. Showing saved data from ${formatPacific(saved.savedAt)}; it may be out of date.`,
      };
    }

    // 4. Nothing saved: empty data and a readable message
    return {
      data: emptyData,
      isFallback: true,
      retrievedAt: new Date(),
      message: this.messageFor(fault),
      unavailable: true,
    };
  }

  logFailure(fault: ApiFault, outcome?: FallbackOutcome, module?: string): void {
    // One line: time, module, provider, resource, kind, status, outcome.
    // No stack trace and no credentials.
    console.error(
      `[ERROR] ${new Date().toISOString()} module=${module ?? "none"} provider=${fault.provider} resource=${fault.resource} kind=${fault.kind} status=${fault.httpStatus ?? "none"} fallback=${outcome ?? "none"}`,
    );
  }

  private labelFor(fault: ApiFault): string {
    return PROVIDER_LABELS[fault.provider] ?? "Some data";
  }

  private messageFor(fault: ApiFault): string {
    const what = this.labelFor(fault);
    if (fault.kind === "timeout") {
      return `${what} took too long to load. Please try again in a moment.`;
    }
    return `${what} is currently unavailable.`;
  }
}
