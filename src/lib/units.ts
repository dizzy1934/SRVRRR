export type UnitSystem = "metric" | "us";
export const UNIT_STORAGE_KEY = "bay-explorer:units";

export function readUnitPreference(storage?: Pick<Storage, "getItem">): UnitSystem {
  try { return storage?.getItem(UNIT_STORAGE_KEY) === "us" ? "us" : "metric"; }
  catch { return "metric"; }
}

export function saveUnitPreference(units: UnitSystem, storage?: Pick<Storage, "setItem">): void {
  try { storage?.setItem(UNIT_STORAGE_KEY, units); } catch { /* Private browsing can disable storage. */ }
}

export function displayMeasurement(value: number, unit: string, units: UnitSystem) {
  return unit === "°C" && units === "us"
    ? { value: Math.round((value * 9 / 5 + 32) * 10) / 10, unit: "°F" }
    : { value, unit };
}

export function radiusLabel(units: UnitSystem): string {
  return units === "us" ? "about 3.1 mi" : "5 km";
}

export function isOlderReading(collectedAt: Date, now: Date): boolean {
  return now.getTime() - collectedAt.getTime() > 24 * 60 * 60 * 1000;
}
