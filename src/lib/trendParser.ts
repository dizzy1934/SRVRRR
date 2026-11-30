import { pacificDateKey, windowDates } from "./dateWindow";
import type { DateWindow, Measurement, TrendSeries } from "./types";

export function dailyAverages(sensor: Measurement, readings: Measurement[], window: DateWindow): TrendSeries {
  const sums = new Map<string, { sum: number; count: number }>();
  const seen = new Set<number>();
  for (const reading of readings) {
    const time = reading.collectedAt.getTime();
    if (!sensor.seriesId || reading.seriesId !== sensor.seriesId || reading.stationId !== sensor.stationId ||
        reading.parameterCode !== sensor.parameterCode || reading.unit !== sensor.unit ||
        time < Date.parse(window.startAt) || time >= Date.parse(window.endAt) || seen.has(time)) continue;
    seen.add(time);
    const date = pacificDateKey(reading.collectedAt);
    const previous = sums.get(date) ?? { sum: 0, count: 0 };
    sums.set(date, { sum: previous.sum + reading.value, count: previous.count + 1 });
  }
  return {
    parameterCode: sensor.parameterCode, parameterName: sensor.parameterName,
    seriesId: sensor.seriesId ?? null, unit: sensor.unit, sourceUrl: sensor.sourceUrl,
    days: windowDates(window).map((date) => {
      const day = sums.get(date);
      return { date, value: day ? day.sum / day.count : null, count: day?.count ?? 0 };
    }),
  };
}
