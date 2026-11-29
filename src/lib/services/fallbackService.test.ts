import { FallbackService } from "./fallbackService";
import { ApiFault } from "../types";

describe("FallbackService", () => {
  const service = new FallbackService();

  it("returns empty data flagged as fallback with a friendly message", () => {
    const fault = new ApiFault({ provider: "USGS", resource: "x", kind: "http", httpStatus: 503 });
    const spy = jest.spyOn(console, "error").mockImplementation(() => {});

    const result = service.handle<number[]>(fault, []);

    expect(result.data).toEqual([]);
    expect(result.isFallback).toBe(true);
    expect(result.message).toBe("Water quality data is currently unavailable.");
    spy.mockRestore();
  });

  it("uses a timeout-specific message", () => {
    const fault = new ApiFault({ provider: "iNaturalist", resource: "x", kind: "timeout" });
    const spy = jest.spyOn(console, "error").mockImplementation(() => {});
    expect(service.handle(fault, []).message).toBe(
      "Wildlife data took too long to load. Please try again in a moment.",
    );
    spy.mockRestore();
  });

  it("falls back to a generic label for an unknown provider", () => {
    const fault = new ApiFault({ provider: "Other", resource: "x", kind: "network" });
    const spy = jest.spyOn(console, "error").mockImplementation(() => {});
    expect(service.handle(fault, []).message).toBe("Some data is currently unavailable.");
    spy.mockRestore();
  });

  it("logs one line with no stack trace", () => {
    const spy = jest.spyOn(console, "error").mockImplementation(() => {});
    service.logFailure(new ApiFault({ provider: "USGS", resource: "r", kind: "http", httpStatus: 500 }));
    const line = String(spy.mock.calls[0][0]);
    expect(line).toContain("provider=USGS");
    expect(line).toContain("kind=http");
    expect(line).toContain("status=500");
    expect(line).toContain("module=none");
    expect(line).toContain("fallback=none");
    expect(line).not.toContain("\n");
    spy.mockRestore();
  });

  describe("with saved content", () => {
    const fault = new ApiFault({ provider: "USGS", resource: "x", kind: "http", httpStatus: 503 });
    let spy: jest.SpyInstance;
    beforeEach(() => {
      spy = jest.spyOn(console, "error").mockImplementation(() => {});
    });
    afterEach(() => spy.mockRestore());

    it("returns the saved data with its original timestamps and an outdated notice", () => {
      const svc = new FallbackService();
      const collectedAt = new Date("2026-11-02T01:45:00Z");
      svc.remember("k", [{ collectedAt }]);

      const result = svc.handle<{ collectedAt: Date }[]>(fault, [], { cacheKey: "k" });

      expect(result.isFallback).toBe(true);
      expect(result.data[0].collectedAt.getTime()).toBe(collectedAt.getTime());
      expect(result.message).toContain("Showing saved data from");
      expect(result.message).toContain("may be out of date");
    });

    it("returns empty data and a readable message when nothing is saved", () => {
      const result = new FallbackService().handle<number[]>(fault, [], { cacheKey: "none-here" });
      expect(result.data).toEqual([]);
      expect(result.message).toBe("Water quality data is currently unavailable.");
    });

    it("does not crash when the cache lookup itself fails", () => {
      const brokenCache = {
        get: () => {
          throw new Error("cache down");
        },
        set: () => {},
      };
      const svc = new FallbackService(brokenCache as never);
      const result = svc.handle<number[]>(fault, [], { cacheKey: "k" });
      expect(result.data).toEqual([]);
      expect(result.isFallback).toBe(true);
    });

    it("logs the module and what the visitor saw instead", () => {
      const svc = new FallbackService();
      svc.remember("k", [1]);
      svc.handle(fault, [], { cacheKey: "k", module: "M2" });
      svc.handle(fault, [], { cacheKey: "other", module: "M2" });
      expect(String(spy.mock.calls[0][0])).toContain("module=M2");
      expect(String(spy.mock.calls[0][0])).toContain("fallback=saved");
      expect(String(spy.mock.calls[1][0])).toContain("fallback=none");
    });

    it("never puts credentials or stack traces in the user-facing message", () => {
      const result = new FallbackService().handle<number[]>(fault, []);
      expect(result.message).not.toContain("Error:");
      expect(result.message).not.toContain("at ");
    });
  });
});
