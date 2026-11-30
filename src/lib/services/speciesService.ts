import { createHash } from "node:crypto";
import { ApiClient } from "../apiClient";
import { sightingsWindow, windowKey } from "../dateWindow";
import { DataResult, DateWindow, MonitoringStation, Sightings, SpeciesObservation } from "../types";
import { isSightings } from "../validation";
import {
  isInatResponse, isNatureServeResponse, NatureServeResponse,
  normalizeScientificName, parseSpeciesCount, parseStatus,
} from "../wildlifeParser";
import { FallbackService, FRESH_MS } from "./fallbackService";

const ANIMAL_TAXA = "Aves,Mammalia,Actinopterygii,Reptilia,Amphibia";

export class SpeciesService {
  constructor(
    private readonly inat: ApiClient,
    private readonly natureServe: ApiClient,
    private readonly fallback: FallbackService,
  ) {}

  // Sightings never await NatureServe. Each group has its own reusable snapshot.
  async getSightings(station: MonitoringStation, now = new Date()): Promise<DataResult<Sightings>> {
    const window = sightingsWindow(now);
    const [animals, plants] = await Promise.all([
      this.fetchSightings(station, "animals", ANIMAL_TAXA, 10, window),
      this.fetchSightings(station, "plants", "Plantae", 4, window),
    ]);
    const seen = new Set<number>();
    const species = [...animals.data.species, ...plants.data.species].filter((item) => {
      if (seen.has(item.taxonId)) return false;
      seen.add(item.taxonId);
      return true;
    });
    const notices = [animals, plants].flatMap((result, index) => {
      if (!result.message) return [];
      return [result.unavailable
        ? `${index === 0 ? "Animal" : "Plant"} sightings are currently unavailable.`
        : `${index === 0 ? "Animal" : "Plant"} sightings: ${result.message}`];
    });
    const unavailable = Boolean(animals.unavailable && plants.unavailable);
    const displayedWindow = windowKey(animals.data.window) === windowKey(plants.data.window) ? animals.data.window : window;
    return {
      data: { species, window: displayedWindow, groupWindows: { animals: animals.data.window, plants: plants.data.window } },
      isFallback: animals.isFallback && plants.isFallback,
      retrievedAt: new Date(Math.min(animals.retrievedAt.getTime(), plants.retrievedAt.getTime())),
      unavailable,
      message: unavailable ? animals.message : (notices.join(" ") || null),
    };
  }

  getRanks(species: SpeciesObservation[]): Promise<DataResult<NatureServeResponse>> {
    const names = [...new Set(species.map((s) => normalizeScientificName(s.scientificName)))].sort();
    const key = createHash("sha256").update(JSON.stringify(names)).digest("hex");
    return this.fallback.load(`natureserve:ranks:${key}`, {
      freshMs: FRESH_MS.ranks, module: "M3", provider: "NatureServe", resource: "data/speciesSearch",
      empty: { results: [] }, validate: isNatureServeResponse,
      load: async () => names.length === 0 ? { results: [] } : this.natureServe.post(
        "data/speciesSearch",
        {
          criteriaType: "species",
          textCriteria: names.map((name) => ({
            paramType: "textSearch", searchToken: name, matchAgainst: "scientificName", operator: "equals",
          })),
          pagingOptions: { page: 0, recordsPerPage: 100 },
        },
        isNatureServeResponse,
      ),
    });
  }

  // Retained for module consumers that need a fully enriched result. The page
  // calls getSightings and getRanks separately so it can stream the two stages.
  async getSpecies(station: MonitoringStation): Promise<DataResult<SpeciesObservation[]>> {
    const sightings = await this.getSightings(station);
    if (sightings.unavailable) return { ...sightings, data: [] };
    const ranks = await this.getRanks(sightings.data.species);
    return {
      ...sightings,
      data: sightings.data.species.map((s) => ({
        ...s, status: parseStatus(ranks.data.results, s), statusUnavailable: ranks.unavailable ?? false,
      })),
      message: [sightings.message, ranks.message].filter(Boolean).join(" ") || null,
    };
  }

  private fetchSightings(
    station: MonitoringStation, group: string, taxa: string, limit: number, window: DateWindow,
  ): Promise<DataResult<Sightings>> {
    return this.fallback.load(`inaturalist:sightings:${station.stationId}:${group}`, {
      freshMs: FRESH_MS.sightings, window: windowKey(window), module: "M3", provider: "iNaturalist",
      resource: `observations/species_counts:${group}`, empty: { species: [], window }, validate: isSightings,
      load: async () => {
        const response = await this.inat.get("observations/species_counts", {
          lat: station.latitude, lng: station.longitude, radius: 5, iconic_taxa: taxa,
          quality_grade: "research", d1: window.startDate, d2: window.endDate,
          per_page: limit, locale: "en",
        }, isInatResponse);
        return {
          window,
          species: response.results.flatMap((item) => {
            const parsed = parseSpeciesCount(item);
            return parsed ? [parsed] : [];
          }),
        };
      },
    });
  }
}
