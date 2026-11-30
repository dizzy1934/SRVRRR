import { WaterQualityService } from "./waterQualityService";
import { FallbackService } from "./fallbackService";
import { ExplanationStore } from "../repositories/explanationStore";
import { clientReturning, fakeResponse } from "../testing/helpers";
import type { Measurement } from "../types";

const sensor: Measurement = {
  stationId: "A", seriesId: "selected", parameterCode: "00010", parameterName: "Water temperature",
  value: 18, unit: "°C", collectedAt: new Date("2026-11-30T00:00:00Z"), sourceUrl: "https://example.test/A",
};

it("queries continuous history with the latest sensor, follows cursors, and refreshes the Pacific window", async () => {
  const urls: URL[] = [];
  const service = new WaterQualityService(clientReturning(async (url) => {
    const u = new URL(url); urls.push(u);
    return fakeResponse({
      features: [{ properties: {
        monitoring_location_id: "A", time_series_id: "selected", parameter_code: "00010",
        value: u.searchParams.has("cursor") ? "20" : "10", unit_of_measure: "degC",
        time: u.searchParams.has("cursor") ? "2026-11-22T09:00:00Z" : "2026-11-22T08:00:00Z",
      } }],
      links: u.searchParams.has("cursor") ? [] : [{ rel: "next", href: "https://api.waterdata.usgs.gov/items?cursor=page2" }],
    });
  }, "USGS"), new FallbackService(), new ExplanationStore());
  const now = new Date("2026-11-30T01:00:00Z");
  const result = await service.getTrends("A", [sensor], now);
  await service.getTrends("A", [sensor], now);
  expect(urls).toHaveLength(2);
  expect(urls[0].pathname).toContain("continuous/items");
  expect(urls[0].searchParams.get("time_series_id")).toBe("selected");
  expect(urls[0].searchParams.get("datetime")).toBe("2026-11-22T08:00:00.000Z/2026-11-29T08:00:00.000Z");
  expect(result.data.series[0].days[0].value).toBe(15);
  expect(result.data.series[1].days.every((day) => day.value === null)).toBe(true);
  await service.getTrends("A", [sensor], new Date("2026-11-30T08:00:00Z"));
  expect(urls).toHaveLength(4);
  await service.getTrends("A", [{ ...sensor, seriesId: "different" }], now);
  expect(urls).toHaveLength(6);
});

it("returns a readable failure without affecting independently loaded latest readings", async () => {
  const spy = jest.spyOn(console, "error").mockImplementation(() => {});
  const service = new WaterQualityService(clientReturning(async (url) => fakeResponse(
    url.includes("latest-continuous") ? { features: [] } : {}, url.includes("latest-continuous") ? 200 : 503,
  ), "USGS"), new FallbackService(), new ExplanationStore());
  const [latest, trends] = await Promise.all([service.getMeasurements("A"), service.getTrends("A", [sensor])]);
  expect(latest.isFallback).toBe(false);
  expect(trends.unavailable).toBe(true);
  spy.mockRestore();
});
