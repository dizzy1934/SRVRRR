import { SpeciesService } from "./speciesService";
import { FallbackService } from "./fallbackService";
import { clientReturning, fakeResponse } from "../testing/helpers";
import { MonitoringStation } from "../types";
import { FRESH_MS } from "./fallbackService";

const station: MonitoringStation = {
  stationId: "USGS-1",
  name: "Test station",
  latitude: 37.5844,
  longitude: -122.2508,
  dataSource: "USGS",
};

const inatBody = {
  results: [
    { count: 3, taxon: { id: 1, name: "Rallus obsoletus", preferred_common_name: "Ridgway's Rail", iconic_taxon_name: "Aves" } },
    { count: 2, taxon: { id: 2, name: "Ardea herodias", preferred_common_name: "Great Blue Heron", iconic_taxon_name: "Aves" } },
  ],
};

function makeService(
  inat: Parameters<typeof clientReturning>[0],
  ns: Parameters<typeof clientReturning>[0],
) {
  return new SpeciesService(
    clientReturning(inat, "iNaturalist"),
    clientReturning(ns, "NatureServe"),
    new FallbackService(),
  );
}

describe("SpeciesService", () => {
  let spy: jest.SpyInstance;
  beforeEach(() => {
    spy = jest.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => spy.mockRestore());

  it("returns species with conservation status where NatureServe has one", async () => {
    const service = makeService(
      async () => fakeResponse(inatBody),
      async (_u, init) => {
        const names = JSON.parse(String(init?.body)).textCriteria.map((item: { searchToken: string }) => item.searchToken);
        return fakeResponse({
          results: names.includes("rallus obsoletus") ? [{ scientificName: "Rallus obsoletus", roundedGRank: "G1" }] : [],
        });
      },
    );

    const result = await service.getSpecies(station);

    expect(result.isFallback).toBe(false);
    expect(result.message).toBeNull();
    expect(result.data).toHaveLength(2);
    expect(result.data[0].status?.statusCode).toBe("G1");
    expect(result.data[1].status).toBeNull();
  });

  it("queries iNaturalist near the station", async () => {
    let url = "";
    const service = makeService(
      async (u) => {
        url = u;
        return fakeResponse({ results: [] });
      },
      async () => fakeResponse({ results: [] }),
    );
    await service.getSpecies(station);
    expect(url).toContain("lat=37.5844");
    expect(url).toContain("lng=-122.2508");
    expect(url).toContain("radius=5");
  });

  it("returns a fallback result when iNaturalist fails", async () => {
    const service = makeService(
      async () => fakeResponse({}, 500),
      async () => fakeResponse({ results: [] }),
    );
    const result = await service.getSpecies(station);
    expect(result).toMatchObject({ data: [], isFallback: true });
    expect(result.message).toBe("Wildlife data is currently unavailable.");
  });

  it("treats an unexpected iNaturalist shape as a fault, not a crash", async () => {
    const service = makeService(
      async () => fakeResponse({ surprise: true }),
      async () => fakeResponse({ results: [] }),
    );
    const result = await service.getSpecies(station);
    expect(result.isFallback).toBe(true);
  });

  it("still shows sightings, with empty status and a notice, when NatureServe fails", async () => {
    const service = makeService(
      async () => fakeResponse(inatBody),
      async () => fakeResponse({}, 500),
    );
    const result = await service.getSpecies(station);
    expect(result.isFallback).toBe(false);
    expect(result.data).toHaveLength(2);
    expect(result.data.every((s) => s.status === null)).toBe(true);
    expect(result.message).toBe("Conservation status data is currently unavailable.");
    expect(spy).toHaveBeenCalledTimes(1); // logged once, not once per species
  });

  it("shows saved species when iNaturalist fails after an earlier success", async () => {
    let fail = false;
    const service = makeService(
      async () => (fail ? fakeResponse({}, 500) : fakeResponse(inatBody)),
      async () => fakeResponse({ results: [] }),
    );
    await service.getSpecies(station);
    fail = true;
    const clock = jest.spyOn(Date, "now").mockReturnValue(Date.now() + FRESH_MS.sightings + 1);
    const result = await service.getSpecies(station);
    clock.mockRestore();
    expect(result.isFallback).toBe(true);
    expect(result.data).toHaveLength(2);
    expect(result.message).toContain("may be out of date");
  });

  it("keeps optional fields empty instead of dropping the species", async () => {
    const service = makeService(
      async () => fakeResponse({ results: [{ count: 1, taxon: { id: 9, name: "Genus species" } }] }),
      async () => fakeResponse({ results: [] }),
    );
    const result = await service.getSpecies(station);
    expect(result.data[0]).toMatchObject({ commonName: null, imageUrl: null, status: null });
  });

  it("does not attach another species' conservation record", async () => {
    const service = makeService(
      async () => fakeResponse(inatBody),
      async () => fakeResponse({ results: [{ scientificName: "Completely different", roundedGRank: "G1" }] }),
    );
    const result = await service.getSpecies(station);
    expect(result.data.every((s) => s.status === null)).toBe(true);
  });

  describe("plants", () => {
    const plantBody = {
      results: [
        { count: 5, taxon: { id: 50, name: "Salicornia pacifica", preferred_common_name: "Pickleweed", iconic_taxon_name: "Plantae" } },
      ],
    };
    // Answers by which group of organisms was requested.

    it("asks for animals and plants separately and shows both", async () => {
      const urls: string[] = [];
      const service = makeService(
        async (u) => {
          urls.push(u);
          return fakeResponse(u.includes("iconic_taxa=Plantae") ? plantBody : inatBody);
        },
        async () => fakeResponse({ results: [] }),
      );
      const result = await service.getSpecies(station);
      expect(urls).toHaveLength(2);
      expect(result.data).toHaveLength(3);
      expect(result.data.map((s) => s.organismType)).toContain("Plant");
      expect(result.message).toBeNull();
    });

    it("still shows animals, with a notice, when only the plants request fails", async () => {
      const spy = jest.spyOn(console, "error").mockImplementation(() => {});
      const service = makeService(
        async (u) => (u.includes("iconic_taxa=Plantae") ? fakeResponse({}, 500) : fakeResponse(inatBody)),
        async () => fakeResponse({ results: [] }),
      );
      const result = await service.getSpecies(station);
      expect(result.isFallback).toBe(false);
      expect(result.data).toHaveLength(2);
      expect(result.message).toBe("Plant sightings are currently unavailable.");
      spy.mockRestore();
    });

    it("keeps plants and reports the animals failure", async () => {
      const spy = jest.spyOn(console, "error").mockImplementation(() => {});
      const service = makeService(
        async (u) => (u.includes("iconic_taxa=Plantae") ? fakeResponse(plantBody) : fakeResponse({}, 500)),
        async () => fakeResponse({ results: [] }),
      );
      const result = await service.getSpecies(station);
      expect(result.isFallback).toBe(false);
      expect(result.data).toHaveLength(1);
      expect(result.data[0].organismType).toBe("Plant");
      expect(result.message).toContain("Animal sightings are currently unavailable");
      spy.mockRestore();
    });

    it("lists a species once when both requests return it", async () => {
      const service = makeService(
        async () => fakeResponse(inatBody),
        async () => fakeResponse({ results: [] }),
      );
      const result = await service.getSpecies(station);
      expect(result.data).toHaveLength(2);
    });

    it("keeps each successful group snapshot when another group fails", async () => {
      const spy = jest.spyOn(console, "error").mockImplementation(() => {});
      let phase = 0; // 0: plants fail, 1: everything fails
      const service = makeService(
        async (u) => {
          if (phase === 1) return fakeResponse({}, 500);
          return u.includes("iconic_taxa=Plantae") ? fakeResponse({}, 500) : fakeResponse(inatBody);
        },
        async () => fakeResponse({ results: [] }),
      );
      await service.getSpecies(station);
      phase = 1;
      const clock = jest.spyOn(Date, "now").mockReturnValue(Date.now() + FRESH_MS.sightings + 1);
      const result = await service.getSpecies(station);
      clock.mockRestore();
      expect(result.data).toHaveLength(2);
      expect(result.message).toContain("Showing saved data");
      expect(result.message).toContain("Plant sightings are currently unavailable");
      spy.mockRestore();
    });
  });
});
