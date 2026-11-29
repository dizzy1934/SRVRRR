import { ResponseCache } from "./responseCache";

describe("ResponseCache", () => {
  it("returns what was saved, with the time it was saved", () => {
    const cache = new ResponseCache();
    const before = Date.now();
    cache.set("k", { a: 1 });
    const hit = cache.get<{ a: number }>("k");
    expect(hit?.data).toEqual({ a: 1 });
    expect((hit?.savedAt.getTime() ?? 0) >= before).toBe(true);
  });

  it("returns null for a key that was never saved", () => {
    expect(new ResponseCache().get("missing")).toBeNull();
  });

  it("keeps the newest copy when the same key is saved twice", () => {
    const cache = new ResponseCache();
    cache.set("k", 1);
    cache.set("k", 2);
    expect(cache.get<number>("k")?.data).toBe(2);
  });
});
