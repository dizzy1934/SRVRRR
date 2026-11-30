import { ApiFault } from "../types";
import { FallbackService, FRESH_MS } from "../services/fallbackService";
import { ResponseCache, SNAPSHOT_MAX_AGE_MS } from "./responseCache";

type Snapshot = { value: number; collectedAt: Date };
const valid = (data: unknown): data is Snapshot => typeof data === "object" && data !== null &&
  typeof (data as Snapshot).value === "number" && (data as Snapshot).collectedAt instanceof Date;
const fault = new ApiFault({ provider: "USGS", resource: "latest", kind: "timeout" });
const sample: Snapshot = { value: 15, collectedAt: new Date("2026-11-01T01:00:00Z") };
const options = (load = jest.fn(async () => sample)) => ({
  freshMs: FRESH_MS.latest, module: "M2", provider: "USGS", resource: "latest",
  empty: { value: 0, collectedAt: new Date(0) }, validate: valid, load,
});

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date("2026-11-30T01:00:00Z"));
  jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

it.each(Object.entries(FRESH_MS))("reuses %s only for its fresh interval", async (_resource, freshMs) => {
  const service = new FallbackService();
  const config = { ...options(), freshMs };
  const first = await service.load("A", config);
  jest.advanceTimersByTime(freshMs - 1);
  const hit = await service.load("A", config);
  expect(config.load).toHaveBeenCalledTimes(1);
  expect(hit.retrievedAt).toEqual(first.retrievedAt);
  jest.advanceTimersByTime(1);
  await service.load("A", config);
  expect(config.load).toHaveBeenCalledTimes(2);
});

it("coalesces concurrent misses, isolates stations, and rechecks the date window", async () => {
  const service = new FallbackService();
  let release!: (data: Snapshot) => void;
  const config = options(jest.fn(() => new Promise<Snapshot>((resolve) => { release = resolve; })));
  const requests = [service.load("A", config), service.load("A", config)];
  await Promise.resolve();
  release(sample);
  await Promise.all(requests);
  expect(config.load).toHaveBeenCalledTimes(1);
  const next = { ...options(), window: "2026-11-01/2026-11-07" };
  await service.load("A", next);
  await service.load("A", next);
  await service.load("A", { ...next, window: "2026-11-02/2026-11-08" });
  await service.load("B", next);
  expect(next.load).toHaveBeenCalledTimes(3);
});

it("keeps original dates during failures and expires fallback snapshots after seven days", async () => {
  const service = new FallbackService();
  const first = await service.load("A", options());
  const failure = options(jest.fn(async () => { throw fault; }));
  jest.advanceTimersByTime(FRESH_MS.latest);
  const saved = await service.load("A", failure);
  expect(saved).toMatchObject({ data: sample, isFallback: true, retrievedAt: first.retrievedAt });
  expect(saved.message).toContain("Showing saved data");
  jest.advanceTimersByTime(SNAPSHOT_MAX_AGE_MS);
  expect((await service.load("A", failure)).unavailable).toBe(true);
});

it("shares JSON-serialized runtime snapshots across instances and revives dates", async () => {
  const store = new Map<string, unknown>();
  const runtime = {
    get: jest.fn(async (key: string) => store.get(key)),
    set: jest.fn(async (key: string, value: unknown) => { store.set(key, JSON.parse(JSON.stringify(value))); }),
  };
  await new FallbackService(new ResponseCache(runtime)).load("A", options());
  const config = options();
  const result = await new FallbackService(new ResponseCache(runtime)).load("A", config);
  expect(config.load).not.toHaveBeenCalled();
  expect(result.data.collectedAt).toBeInstanceOf(Date);
  expect(result.data.collectedAt).toEqual(sample.collectedAt);
  expect(runtime.set).toHaveBeenCalledWith("bay-explorer:v2:A", expect.anything(), { ttl: 604800 });
});

it("continues using memory when runtime reads and writes fail", async () => {
  const runtime = { get: jest.fn(async () => { throw new Error("down"); }), set: jest.fn(async () => { throw new Error("down"); }) };
  const service = new FallbackService(new ResponseCache(runtime));
  const config = options();
  expect((await service.load("A", config)).isFallback).toBe(false);
  await service.load("A", config);
  expect(config.load).toHaveBeenCalledTimes(1);
  jest.advanceTimersByTime(FRESH_MS.latest);
  expect((await service.load("A", options(jest.fn(async () => { throw fault; })))).message).toContain("Showing saved data");
});

it("reuses a shared refresh when this instance's memory snapshot is stale", async () => {
  const data = new Map<string, unknown>();
  const runtime = {
    get: async (key: string) => data.get(key),
    set: async (key: string, value: unknown) => { data.set(key, JSON.parse(JSON.stringify(value))); },
  };
  const firstInstance = new FallbackService(new ResponseCache(runtime));
  await firstInstance.load("A", options());
  jest.advanceTimersByTime(FRESH_MS.latest + 1);
  const refreshed = { ...sample, value: 20 };
  await new FallbackService(new ResponseCache(runtime)).load("A", options(jest.fn(async () => refreshed)));
  const config = options();
  expect((await firstInstance.load("A", config)).data.value).toBe(20);
  expect(config.load).not.toHaveBeenCalled();
});

it("rejects corrupt runtime data and never saves failed provider responses", async () => {
  const runtime = {
    get: jest.fn(async () => ({ savedAt: { $bayDate: new Date().toISOString() }, data: { wrong: true } })),
    set: jest.fn(async () => {}),
  };
  const service = new FallbackService(new ResponseCache(runtime));
  const result = await service.load("A", options(jest.fn(async () => { throw fault; })));
  expect(result.unavailable).toBe(true);
  expect(runtime.set).not.toHaveBeenCalled();
});
