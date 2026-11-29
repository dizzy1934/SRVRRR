import { ApiClient } from "../apiClient";
import { ExplanationStore } from "../repositories/explanationStore";
import { ApiFault, DataResult, Measurement } from "../types";
import { UsgsFeature, parseFeature, pickLatest } from "../usgsParser";
import { FallbackService } from "./fallbackService";

// The part of the USGS response we use: the list of readings.
interface UsgsResponse {
  features: UsgsFeature[];
}

// Shape check: ApiClient rejects a body without a "features" list as malformed.
function isUsgsResponse(body: unknown): body is UsgsResponse {
  return (
    typeof body === "object" &&
    body !== null &&
    Array.isArray((body as { features?: unknown }).features)
  );
}

export class WaterQualityService {
  private readonly client: ApiClient;
  private readonly fallback: FallbackService;
  private readonly explanations: ExplanationStore;

  constructor(client: ApiClient, fallback: FallbackService, explanations: ExplanationStore) {
    this.client = client;
    this.fallback = fallback;
    this.explanations = explanations;
  }

  async getMeasurements(stationId: string): Promise<DataResult<Measurement[]>> {
    try {
      // 1. Ask USGS for the station's latest readings
      const response = await this.client.get<UsgsResponse>(
        "collections/latest-continuous/items",
        { f: "json", monitoring_location_id: stationId, limit: 100 },
        isUsgsResponse,
      );

      // 2. Turn each reading into a Measurement, dropping the unusable ones
      const parsed: Measurement[] = [];
      for (const feature of response.features) {
        const measurement = parseFeature(feature);
        if (measurement !== null) {
          parsed.push(measurement);
        }
      }

      // 3. Keep the newest reading per parameter
      const latest = pickLatest(parsed);

      // 4. Attach a plain-language explanation to each measurement
      const translated: Measurement[] = [];
      for (const measurement of latest) {
        translated.push(await this.translate(measurement));
      }

      // 5. Save a copy in case USGS fails next time, then wrap and return
      this.fallback.remember(this.cacheKey(stationId), translated);
      return { data: translated, isFallback: false, retrievedAt: new Date(), message: null };
    } catch (err) {
      // 6. A known failure becomes a friendly fallback result
      if (err instanceof ApiFault) {
        return this.fallback.handle<Measurement[]>(err, [], {
          module: "M2",
          cacheKey: this.cacheKey(stationId),
        });
      }
      // Anything else is a bug in our code; don't hide it
      throw err;
    }
  }

  private cacheKey(stationId: string): string {
    return `usgs:latest:${stationId}`;
  }

  // Pairs a measurement with its explanation, if one exists.
  private async translate(measurement: Measurement): Promise<Measurement> {
    const explanation = await this.explanations.findByCode(measurement.parameterCode);
    if (explanation === null) {
      return measurement;
    }
    return { ...measurement, explanation };
  }
}