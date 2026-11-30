import { SpeciesService } from "./speciesService";
import { FallbackService } from "./fallbackService";
import { clientReturning, fakeResponse } from "../testing/helpers";
import type { MonitoringStation, SpeciesObservation } from "../types";

const station: MonitoringStation = { stationId: "A", name: "Bay", latitude: 37.5, longitude: -122.2, dataSource: "USGS" };
const bird = { count: 3, taxon: { id: 1, name: "Ardea herodias", iconic_taxon_name: "Aves" } };
const observation: SpeciesObservation = { taxonId: 1, scientificName: "Ardea herodias", commonName: null, organismType: "Bird", imageUrl: null, status: null };

it("loads both groups in parallel with research-grade dates and never waits for ranks", async () => {
  const urls: URL[] = [];
  const releases: (() => void)[] = [];
  const ns = jest.fn(async () => fakeResponse({ results: [] }));
  const service = new SpeciesService(clientReturning((url) => {
    urls.push(new URL(url));
    return new Promise<Response>((resolve) => releases.push(() => resolve(fakeResponse({ results: [bird] }))));
  }), clientReturning(ns), new FallbackService());
  const pending = service.getSightings(station, new Date("2026-11-30T07:59:59Z"));
  await Promise.resolve();
  expect(urls).toHaveLength(2);
  for (const url of urls) {
    expect(url.searchParams.get("quality_grade")).toBe("research");
    expect(url.searchParams.get("d1")).toBe("2026-10-31");
    expect(url.searchParams.get("d2")).toBe("2026-11-29");
  }
  releases.forEach((release) => release());
  expect((await pending).data.species).toHaveLength(1);
  expect(ns).not.toHaveBeenCalled();
  await service.getSightings(station, new Date("2026-11-30T07:59:59Z"));
  expect(urls).toHaveLength(2);
});

it("uses one exact-name batch and shares it across name order, case, and taxon IDs", async () => {
  const ns = jest.fn<Promise<Response>, [string, RequestInit?]>(async () => fakeResponse({ results: [{ scientificName: "Ardea herodias", roundedGRank: "G5" }] }));
  const service = new SpeciesService(clientReturning(async () => fakeResponse({ results: [] })), clientReturning(ns), new FallbackService());
  const second = { ...observation, taxonId: 2, scientificName: "Rallus obsoletus" };
  await Promise.all([service.getRanks([observation, second]), service.getRanks([second, { ...observation, taxonId: 3, scientificName: "  ARDEA   HERODIAS " }])]);
  expect(ns).toHaveBeenCalledTimes(1);
  const body = JSON.parse(String(ns.mock.calls[0][1]?.body));
  expect(body.textCriteria).toEqual([
    { paramType: "textSearch", searchToken: "ardea herodias", matchAgainst: "scientificName", operator: "equals" },
    { paramType: "textSearch", searchToken: "rallus obsoletus", matchAgainst: "scientificName", operator: "equals" },
  ]);
  expect(body.pagingOptions).toEqual({ page: 0, recordsPerPage: 100 });
  await service.getRanks([observation, second]);
  expect(ns).toHaveBeenCalledTimes(1);
});

it("keeps saved observation windows when a new Pacific day fails to load", async () => {
  const spy = jest.spyOn(console, "error").mockImplementation(() => {});
  let fail = false;
  const service = new SpeciesService(clientReturning(async () => fail ? fakeResponse({}, 503) : fakeResponse({ results: [bird] }), "iNaturalist"),
    clientReturning(async () => fakeResponse({ results: [] })), new FallbackService());
  await service.getSightings(station, new Date("2026-11-30T07:59:59Z"));
  fail = true;
  const result = await service.getSightings(station, new Date("2026-11-30T08:00:00Z"));
  expect(result.data.window.endDate).toBe("2026-11-29");
  expect(result.data.groupWindows?.animals.endDate).toBe("2026-11-29");
  expect(result.data.groupWindows?.plants.endDate).toBe("2026-11-29");
  expect(result.message).toContain("Showing saved data");
  spy.mockRestore();
});

it("distinguishes a failed rank lookup from a successful missing rank", async () => {
  const spy = jest.spyOn(console, "error").mockImplementation(() => {});
  const make = (status: number) => new SpeciesService(clientReturning(async () => fakeResponse({ results: [bird] }), "iNaturalist"),
    clientReturning(async () => fakeResponse({ results: [] }, status), "NatureServe"), new FallbackService());
  expect((await make(200).getSpecies(station)).data[0]).toMatchObject({ status: null, statusUnavailable: false });
  expect((await make(503).getSpecies(station)).data[0]).toMatchObject({ status: null, statusUnavailable: true });
  spy.mockRestore();
});
