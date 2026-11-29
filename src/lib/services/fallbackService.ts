import { ResponseCache } from "../repositories/responseCache";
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
}

function formatSaved(date: Date): string {
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Los_Angeles",
    timeZoneName: "short",
  });
}

export class FallbackService {
  private readonly cache: ResponseCache;

  constructor(cache: ResponseCache = new ResponseCache()) {
    this.cache = cache;
  }

  // Called by a service after every successful request, so there is something
  // to show later if the provider fails.
  remember<T>(cacheKey: string, data: T): void {
    this.cache.set(cacheKey, data);
  }

  handle<T>(fault: ApiFault, emptyData: T, options: HandleOptions = {}): DataResult<T> {
    // 1. Look for a saved copy. If the lookup itself fails, treat it as "none".
    let saved: { data: T; savedAt: Date } | null = null;
    if (options.cacheKey !== undefined) {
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
        message: `${this.labelFor(fault)} is temporarily unavailable. Showing saved data from ${formatSaved(saved.savedAt)}; it may be out of date.`,
      };
    }

    // 4. Nothing saved: empty data and a readable message
    return {
      data: emptyData,
      isFallback: true,
      retrievedAt: new Date(),
      message: this.messageFor(fault),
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
