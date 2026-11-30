import type { DateWindow, Measurement, Sightings, SpeciesObservation, Trends } from "./types";

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isDateWindow(value: unknown): value is DateWindow {
  return isRecord(value) && ["startDate", "endDate"].every((key) =>
    typeof value[key] === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value[key] as string)) &&
    typeof value.startAt === "string" && Number.isFinite(Date.parse(value.startAt)) &&
    typeof value.endAt === "string" && Number.isFinite(Date.parse(value.endAt));
}

export function isMeasurements(data: unknown): data is Measurement[] {
  return Array.isArray(data) && data.every((item) => isRecord(item) &&
    typeof item.stationId === "string" && typeof item.parameterCode === "string" &&
    typeof item.parameterName === "string" && typeof item.value === "number" && Number.isFinite(item.value) &&
    typeof item.unit === "string" && typeof item.sourceUrl === "string" &&
    item.collectedAt instanceof Date && Number.isFinite(item.collectedAt.getTime()) &&
    (item.seriesId === undefined || typeof item.seriesId === "string"));
}

export function isSpecies(data: unknown): data is SpeciesObservation[] {
  return Array.isArray(data) && data.every((item) => isRecord(item) &&
    typeof item.taxonId === "number" && Number.isFinite(item.taxonId) &&
    typeof item.scientificName === "string" && item.scientificName.trim() !== "" &&
    typeof item.organismType === "string" && (item.commonName === null || typeof item.commonName === "string") &&
    (item.imageUrl === null || typeof item.imageUrl === "string") &&
    (item.status === null || (isRecord(item.status) && typeof item.status.statusCode === "string" &&
      typeof item.status.statusLabel === "string" && typeof item.status.source === "string")));
}

export function isSightings(data: unknown): data is Sightings {
  return isRecord(data) && isSpecies(data.species) && isDateWindow(data.window);
}

export function isTrends(data: unknown): data is Trends {
  return isRecord(data) && isDateWindow(data.window) && Array.isArray(data.series) &&
    data.series.every((series) => isRecord(series) && typeof series.parameterCode === "string" &&
      typeof series.parameterName === "string" && typeof series.unit === "string" &&
      (series.seriesId === null || typeof series.seriesId === "string") && typeof series.sourceUrl === "string" &&
      Array.isArray(series.days) && series.days.every((day) => isRecord(day) && typeof day.date === "string" &&
        (day.value === null || (typeof day.value === "number" && Number.isFinite(day.value))) &&
        typeof day.count === "number" && day.count >= 0));
}
