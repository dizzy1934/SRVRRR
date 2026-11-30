import { displayMeasurement, isOlderReading, radiusLabel, readUnitPreference, saveUnitPreference, UNIT_STORAGE_KEY } from "./units";

it("converts temperatures while retaining scientific units", () => {
  expect(displayMeasurement(0, "°C", "us")).toEqual({ value: 32, unit: "°F" });
  expect(displayMeasurement(18.1, "°C", "us")).toEqual({ value: 64.6, unit: "°F" });
  expect(displayMeasurement(18.1, "°C", "metric")).toEqual({ value: 18.1, unit: "°C" });
  for (const unit of ["FNU", "mg/L", "pH"]) expect(displayMeasurement(2, unit, "us")).toEqual({ value: 2, unit });
  expect(radiusLabel("us")).toBe("about 3.1 mi");
  expect(radiusLabel("metric")).toBe("5 km");
});

it("defaults to metric, persists US units, and tolerates disabled or corrupt storage", () => {
  const data = new Map<string, string>();
  const storage = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
  expect(readUnitPreference(storage)).toBe("metric");
  saveUnitPreference("us", storage);
  expect(data.get(UNIT_STORAGE_KEY)).toBe("us");
  expect(readUnitPreference(storage)).toBe("us");
  data.set(UNIT_STORAGE_KEY, "invalid");
  expect(readUnitPreference(storage)).toBe("metric");
  expect(readUnitPreference({ getItem: () => { throw new Error("blocked"); } })).toBe("metric");
  expect(() => saveUnitPreference("us", { setItem: () => { throw new Error("blocked"); } })).not.toThrow();
});

it("labels a reading only when it is older than 24 hours", () => {
  const now = new Date("2026-11-30T01:00:00Z");
  expect(isOlderReading(new Date(now.getTime() - 86_400_000), now)).toBe(false);
  expect(isOlderReading(new Date(now.getTime() - 86_400_001), now)).toBe(true);
});
