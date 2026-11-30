import { ApiClient, QueryParams } from "../apiClient";
import { trendWindow, windowKey } from "../dateWindow";
import { PARAMETERS } from "../parameters";
import { ExplanationStore } from "../repositories/explanationStore";
import { dailyAverages } from "../trendParser";
import { ApiFault, DataResult, Measurement, Trends } from "../types";
import { parseFeature, pickLatest } from "../usgsParser";
import { isMeasurements, isRecord, isTrends } from "../validation";
import { FallbackService, FRESH_MS } from "./fallbackService";

interface UsgsResponse {
  features: unknown[];
  links?: { rel: string; href: string }[];
}

function isUsgsResponse(body: unknown): body is UsgsResponse {
  return isRecord(body) && Array.isArray(body.features) && body.features.every((feature) =>
    isRecord(feature) && isRecord(feature.properties) &&
    typeof feature.properties.monitoring_location_id === "string" &&
    typeof feature.properties.parameter_code === "string" && typeof feature.properties.time === "string" &&
    Number.isFinite(Date.parse(feature.properties.time)) &&
    (feature.properties.value === null || typeof feature.properties.value === "string") &&
    typeof feature.properties.unit_of_measure === "string") &&
    (body.links === undefined || (Array.isArray(body.links) && body.links.every((link) =>
      isRecord(link) && typeof link.rel === "string" && typeof link.href === "string")));
}

export class WaterQualityService {
  constructor(
    private readonly client: ApiClient,
    private readonly fallback: FallbackService,
    private readonly explanations: ExplanationStore,
  ) {}

  getMeasurements(stationId: string): Promise<DataResult<Measurement[]>> {
    return this.fallback.load(`usgs:latest:${stationId}`, {
      freshMs: FRESH_MS.latest, module: "M2", provider: "USGS", resource: "latest-continuous", empty: [],
      validate: (data): data is Measurement[] => isMeasurements(data) && data.every((m) => m.stationId === stationId),
      load: async () => {
        const readings = await this.fetchAll("latest-continuous", {
          monitoring_location_id: stationId, limit: 100,
        });
        return Promise.all(pickLatest(readings.filter((m) => m.stationId === stationId)).map(async (measurement) => {
          const explanation = await this.explanations.findByCode(measurement.parameterCode);
          return explanation ? { ...measurement, explanation } : measurement;
        }));
      },
    });
  }

  getTrends(stationId: string, latest: Measurement[], now = new Date()): Promise<DataResult<Trends>> {
    const window = trendWindow(now);
    const sensors: Measurement[] = PARAMETERS.filter((p) => p.code === "00010" || p.code === "63680").map((p) =>
      latest.find((m) => m.parameterCode === p.code && m.stationId === stationId) ?? {
        stationId, parameterCode: p.code, parameterName: p.name, value: 0,
        unit: p.code === "00010" ? "°C" : "FNU", collectedAt: now,
        sourceUrl: `https://waterdata.usgs.gov/monitoring-location/${stationId}/`,
      });
    const sensorKey = sensors.map((m) => `${m.parameterCode}:${m.seriesId ?? "none"}`).join(",");
    return this.fallback.load(`usgs:trends:${stationId}:${sensorKey}`, {
      freshMs: FRESH_MS.trends, window: windowKey(window), module: "M2", provider: "USGS", resource: "continuous",
      empty: { series: [], window }, validate: isTrends,
      load: async () => ({
        window,
        series: await Promise.all(sensors.map(async (sensor) => {
          const readings = sensor.seriesId ? await this.fetchAll("continuous", {
            monitoring_location_id: stationId, time_series_id: sensor.seriesId,
            parameter_code: sensor.parameterCode, datetime: `${window.startAt}/${window.endAt}`, limit: 10000,
          }) : [];
          return dailyAverages(sensor, readings, window);
        })),
      }),
    });
  }

  private async fetchAll(collection: string, params: QueryParams): Promise<Measurement[]> {
    const readings: Measurement[] = [];
    const cursors = new Set<string>();
    let cursor: string | undefined;
    do {
      const response = await this.client.get<UsgsResponse>(`collections/${collection}/items`, {
        f: "json", ...params, cursor,
      }, isUsgsResponse);
      for (const feature of response.features) {
        const measurement = parseFeature(feature);
        if (measurement) readings.push(measurement);
      }
      const next = response.links?.find((link) => link.rel === "next");
      if (!next) break;
      // Only take the pagination cursor; never follow an arbitrary provider URL.
      try { cursor = new URL(next.href).searchParams.get("cursor") ?? undefined; } catch { cursor = undefined; }
      if (!cursor || cursors.has(cursor) || cursors.size >= 50) {
        throw new ApiFault({ provider: "USGS", resource: collection, kind: "malformed" });
      }
      cursors.add(cursor);
    } while (cursor);
    return readings;
  }
}
