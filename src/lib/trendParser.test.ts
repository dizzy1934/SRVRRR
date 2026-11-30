import { trendWindow } from "./dateWindow";
import { dailyAverages } from "./trendParser";
import type { Measurement } from "./types";

const sensor: Measurement = {
  stationId: "A", seriesId: "sensor-1", parameterCode: "00010", parameterName: "Water temperature",
  value: 18, unit: "°C", collectedAt: new Date("2026-11-30T00:00:00Z"), sourceUrl: "https://example.test/A",
};
const reading = (time: string, value: number, patch: Partial<Measurement> = {}): Measurement => ({
  ...sensor, collectedAt: new Date(time), value, ...patch,
});

it("averages only the selected sensor, preserves gaps, and excludes today and duplicate readings", () => {
  const window = trendWindow(new Date("2026-11-30T01:00:00Z"));
  const series = dailyAverages(sensor, [
    reading("2026-11-22T08:00:00Z", 10), reading("2026-11-23T07:59:59Z", 20),
    reading("2026-11-23T07:59:59Z", 20),
    reading("2026-11-22T07:59:59Z", 900), reading("2026-11-29T08:00:00Z", 900),
    reading("2026-11-22T09:00:00Z", 900, { seriesId: "sensor-2" }),
    reading("2026-11-22T09:00:00Z", 900, { stationId: "B" }),
    reading("2026-11-22T09:00:00Z", 900, { parameterCode: "63680" }),
    reading("2026-11-22T09:00:00Z", 900, { unit: "°F" }),
    reading("2026-11-28T20:00:00Z", 0),
  ], window);
  expect(series.days).toHaveLength(7);
  expect(series.days[0]).toEqual({ date: "2026-11-22", value: 15, count: 2 });
  expect(series.days[1]).toEqual({ date: "2026-11-23", value: null, count: 0 });
  expect(series.days[6].value).toBe(0);
});

it("does not substitute another sensor when the latest reading has no series ID", () => {
  const series = dailyAverages({ ...sensor, seriesId: undefined }, [reading("2026-11-22T08:00:00Z", 10)], trendWindow(new Date("2026-11-30T01:00:00Z")));
  expect(series.days.every((day) => day.value === null)).toBe(true);
});
