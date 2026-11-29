// Integration tests (SFDS 11.2): real module code working together against
// simulated API responses. No live services are called.

import { ExplanationStore } from "./repositories/explanationStore";
import { StationRepository } from "./repositories/stationRepository";
import { FallbackService } from "./services/fallbackService";
import { SpeciesService } from "./services/speciesService";
import { StationService } from "./services/stationService";
import { WaterQualityService } from "./services/waterQualityService";
import { clientReturning, fakeResponse } from "./testing/helpers";

const usgsBody = {
  features: [
    {
      properties: {
        monitoring_location_id: "USGS-11162765",
        parameter_code: "00010",
        time: "2026-11-02T01:45:00+00:00",
        value: "18.1",
        unit_of_measure: "degC",
      },
    },
  ],
};

const inatBody = {
  results: [
    { count: 3, taxon: { id: 1, name: "Rallus obsoletus", preferred_common_name: "Ridgway's Rail", iconic_taxon_name: "Aves" } },
  ],
};

type Respond = Parameters<typeof clientReturning>[0];

// Builds the real services around fake network responses.
function build(usgs: Respond, inat: Respond, natureServe: Respond) {
  const fallback = new FallbackService();
  return {
    stations: new StationService(new StationRepository()),
    water: new WaterQualityService(clientReturning(usgs, "USGS"), fallback, new ExplanationStore()),
    species: new SpeciesService(
      clientReturning(inat, "iNaturalist"),
      clientReturning(natureServe, "NatureServe"),
      fallback,
    ),
  };
}

const ok = (body: unknown): Respond => async () => fakeResponse(body);
const down: Respond = async () => fakeResponse({}, 503);

describe("M1 to M2/M3 handoff", () => {
  it("uses the same station for the water request and the wildlife request", async () => {
    const urls: { usgs: string; inat: string } = { usgs: "", inat: "" };
    const app = build(
      async (u) => ((urls.usgs = u), fakeResponse(usgsBody)),
      async (u) => ((urls.inat = u), fakeResponse(inatBody)),
      ok({ results: [] }),
    );

    const station = await app.stations.getById("USGS-11162765");
    expect(station).not.toBeNull();
    await Promise.all([
      app.water.getMeasurements(station!.stationId),
      app.species.getSpecies(station!),
    ]);

    expect(urls.usgs).toContain("monitoring_location_id=USGS-11162765");
    expect(urls.inat).toContain(`lat=${station!.latitude}`);
    expect(urls.inat).toContain(`lng=${station!.longitude}`);
  });
});

describe("M2/M3 fail independently", () => {
  let spy: jest.SpyInstance;
  beforeEach(() => {
    spy = jest.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => spy.mockRestore());

  it("keeps the water data when wildlife is down", async () => {
    const app = build(ok(usgsBody), down, ok({ results: [] }));
    const station = (await app.stations.getById("USGS-11162765"))!;
    const [water, wildlife] = await Promise.all([
      app.water.getMeasurements(station.stationId),
      app.species.getSpecies(station),
    ]);
    expect(water.isFallback).toBe(false);
    expect(water.data).toHaveLength(1);
    expect(wildlife.isFallback).toBe(true);
  });

  it("keeps the wildlife data when water is down", async () => {
    const app = build(down, ok(inatBody), ok({ results: [] }));
    const station = (await app.stations.getById("USGS-11162765"))!;
    const [water, wildlife] = await Promise.all([
      app.water.getMeasurements(station.stationId),
      app.species.getSpecies(station),
    ]);
    expect(water.isFallback).toBe(true);
    expect(wildlife.isFallback).toBe(false);
    expect(wildlife.data).toHaveLength(1);
  });

  it("does not make water wait for a hung wildlife request", async () => {
    const hung: Respond = (_u, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const err = new Error("aborted");
          err.name = "AbortError";
          reject(err);
        });
      });
    const fallback = new FallbackService();
    const water = new WaterQualityService(clientReturning(ok(usgsBody), "USGS"), fallback, new ExplanationStore());
    const species = new SpeciesService(
      clientReturning(hung, "iNaturalist", 150),
      clientReturning(ok({ results: [] }), "NatureServe"),
      fallback,
    );
    const station = (await new StationService(new StationRepository()).getById("USGS-11162765"))!;

    const finished: string[] = [];
    await Promise.all([
      water.getMeasurements(station.stationId).then(() => finished.push("water")),
      species.getSpecies(station).then(() => finished.push("wildlife")),
    ]);

    expect(finished).toEqual(["water", "wildlife"]); // water finished first
  });
});

describe("M2/M3 to M4 handoff", () => {
  it("turns a provider fault into the DataResult the page receives", async () => {
    const spy = jest.spyOn(console, "error").mockImplementation(() => {});
    const app = build(down, down, down);
    const station = (await app.stations.getById("USGS-11162765"))!;

    const water = await app.water.getMeasurements(station.stationId);
    const wildlife = await app.species.getSpecies(station);

    for (const result of [water, wildlife]) {
      expect(result.isFallback).toBe(true);
      expect(result.data).toEqual([]);
      expect(typeof result.message).toBe("string");
      expect(result.retrievedAt).toBeInstanceOf(Date);
    }
    expect(String(spy.mock.calls[0][0])).toContain("module=M2");
    expect(String(spy.mock.calls[1][0])).toContain("module=M3");
    spy.mockRestore();
  });
});

describe("Station change", () => {
  it("returns each station's own data, so an earlier response cannot replace a later one", async () => {
    const byStation: Respond = async (u) =>
      fakeResponse({
        features: [
          {
            properties: {
              monitoring_location_id: new URL(u).searchParams.get("monitoring_location_id"),
              parameter_code: "00010",
              time: "2026-11-02T01:45:00+00:00",
              value: u.includes("A") ? "10" : "20",
              unit_of_measure: "degC",
            },
          },
        ],
      });
    const app = build(byStation, ok(inatBody), ok({ results: [] }));
    const [a, b] = await Promise.all([app.water.getMeasurements("A"), app.water.getMeasurements("B")]);
    expect(a.data[0].value).toBe(10);
    expect(b.data[0].value).toBe(20);
  });
});
