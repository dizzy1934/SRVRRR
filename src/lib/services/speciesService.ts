import { ApiClient } from "../apiClient";
import { ApiFault, DataResult, MonitoringStation, SpeciesObservation } from "../types";
import {
  isInatResponse,
  isNatureServeResponse,
  parseSpeciesCount,
  parseStatus,
} from "../wildlifeParser";
import { FallbackService } from "./fallbackService";

// How far from the station to look for sightings, and how many to show of each kind.
const RADIUS_KM = 5;
const MAX_ANIMALS = 10;
const MAX_PLANTS = 4;

// Bay-relevant animals (birds, mammals, fish, reptiles, amphibians) and plants
// are requested separately so plants do not crowd out animals, or the reverse.
const ANIMAL_TAXA = "Aves,Mammalia,Actinopterygii,Reptilia,Amphibia";
const PLANT_TAXA = "Plantae";

// Shown when part of the wildlife data could not load but the rest did.
const STATUS_UNAVAILABLE = "Conservation status data is currently unavailable.";
const PLANTS_UNAVAILABLE = "Plant sightings are currently unavailable.";

type PlantResult = { ok: true; species: SpeciesObservation[] } | { ok: false; fault: ApiFault };

export class SpeciesService {
  private readonly inat: ApiClient;
  private readonly natureServe: ApiClient;
  private readonly fallback: FallbackService;

  constructor(inat: ApiClient, natureServe: ApiClient, fallback: FallbackService) {
    this.inat = inat;
    this.natureServe = natureServe;
    this.fallback = fallback;
  }

  // SFDS Algorithm A3. Never throws for a provider failure: the wildlife panel
  // must fail on its own without taking the water cards down (TC-006).
  async getSpecies(station: MonitoringStation): Promise<DataResult<SpeciesObservation[]>> {
    // 1. Ask iNaturalist for plants and animals near the station, side by side.
    //    A plants failure is tolerated; an animals failure is not.
    const plantsRequest: Promise<PlantResult> = this.fetchSightings(station, PLANT_TAXA, MAX_PLANTS).then(
      (species) => ({ ok: true as const, species }),
      (err: unknown) => {
        if (err instanceof ApiFault) return { ok: false as const, fault: err };
        throw err;
      },
    );

    let animals: SpeciesObservation[];
    try {
      animals = await this.fetchSightings(station, ANIMAL_TAXA, MAX_ANIMALS);
    } catch (err) {
      await plantsRequest.catch(() => undefined); // do not leave it dangling
      if (err instanceof ApiFault) {
        return this.fallback.handle<SpeciesObservation[]>(err, [], {
          module: "M3",
          cacheKey: this.cacheKey(station.stationId),
        });
      }
      throw err;
    }

    const plants = await plantsRequest;
    let plantsFailed = false;
    let plantSpecies: SpeciesObservation[] = [];
    if (plants.ok) {
      plantSpecies = plants.species;
    } else {
      plantsFailed = true;
      this.fallback.logFailure(plants.fault, "partial", "M3");
    }

    // Combine, dropping any species that appears in both lists
    const seen = new Set<number>();
    const species: SpeciesObservation[] = [];
    for (const item of [...animals, ...plantSpecies]) {
      if (seen.has(item.taxonId)) continue;
      seen.add(item.taxonId);
      species.push(item);
    }

    // 2. Look up each species' conservation status. A failure here only
    //    leaves that species' status empty; the sightings still show.
    let statusFailed = false;
    const withStatus = await Promise.all(
      species.map(async (s) => {
        try {
          const found = await this.natureServe.post(
            "data/speciesSearch",
            {
              criteriaType: "species",
              textCriteria: [{ paramType: "quickSearch", searchToken: s.scientificName }],
            },
            isNatureServeResponse,
          );
          return { ...s, status: parseStatus(found.results, s) };
        } catch (err) {
          if (err instanceof ApiFault) {
            if (!statusFailed) this.fallback.logFailure(err, "partial", "M3"); // log once, not once per species
            statusFailed = true;
            return s;
          }
          throw err;
        }
      }),
    );

    // 3. Save a complete result for later (not one with anything missing)
    if (!statusFailed && !plantsFailed) {
      this.fallback.remember(this.cacheKey(station.stationId), withStatus);
    }

    // 4. Wrap and return
    const notices: string[] = [];
    if (plantsFailed) notices.push(PLANTS_UNAVAILABLE);
    if (statusFailed) notices.push(STATUS_UNAVAILABLE);
    return {
      data: withStatus,
      isFallback: false,
      retrievedAt: new Date(),
      message: notices.length > 0 ? notices.join(" ") : null,
    };
  }

  // One iNaturalist request for one group of organisms near the station.
  private async fetchSightings(
    station: MonitoringStation,
    taxa: string,
    limit: number,
  ): Promise<SpeciesObservation[]> {
    const response = await this.inat.get(
      "observations/species_counts",
      {
        lat: station.latitude,
        lng: station.longitude,
        radius: RADIUS_KM,
        iconic_taxa: taxa,
        quality_grade: "research",
        per_page: limit,
        locale: "en",
      },
      isInatResponse,
    );

    const found: SpeciesObservation[] = [];
    for (const item of response.results) {
      const parsed = parseSpeciesCount(item);
      if (parsed !== null) found.push(parsed);
    }
    return found;
  }

  private cacheKey(stationId: string): string {
    return `inaturalist:species:${stationId}`;
  }
}
