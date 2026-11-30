import { ApiClient } from "./apiClient";
import { getCache } from "@vercel/functions";
import { ResponseCache } from "./repositories/responseCache";
import { ExplanationStore } from "./repositories/explanationStore";
import { StationRepository } from "./repositories/stationRepository";
import { FallbackService } from "./services/fallbackService";
import { SpeciesService } from "./services/speciesService";
import { StationService } from "./services/stationService";
import { WaterQualityService } from "./services/waterQualityService";

// One shared FallbackService so saved responses are kept in one place.
function responseCache(): ResponseCache {
  try { return new ResponseCache(process.env.VERCEL ? getCache() : undefined); }
  catch { return new ResponseCache(); }
}

const fallbackService = new FallbackService(responseCache());

export const stationService = new StationService(new StationRepository());

export const waterQualityService = new WaterQualityService(
  new ApiClient({ baseUrl: process.env.USGS_API_URL ?? "https://api.waterdata.usgs.gov/ogcapi/v1", provider: "USGS" }),
  fallbackService,
  new ExplanationStore(),
);

// iNaturalist's read-only API needs no key. NatureServe's access terms are still
// unconfirmed (see README), so a failure there only hides conservation status.
export const speciesService = new SpeciesService(
  new ApiClient({ baseUrl: process.env.INATURALIST_API_URL ?? "https://api.inaturalist.org/v1", provider: "iNaturalist" }),
  new ApiClient({ baseUrl: process.env.NATURESERVE_API_URL ?? "https://explorer.natureserve.org/api", provider: "NatureServe" }),
  fallbackService,
);
