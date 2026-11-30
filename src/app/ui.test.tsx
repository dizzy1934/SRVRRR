// UI component states (SFDS 11.1): available, empty, missing-data and fallback.
// Components are rendered to plain HTML text; no browser is needed.

import { renderToStaticMarkup } from "react-dom/server";
import { FallbackNotice } from "./FallbackNotice";
import { MeasurementCards } from "./MeasurementCards";
import { WildlifePanel } from "./WildlifePanel";
import { Measurement, SpeciesObservation } from "../lib/types";
import { TrendCharts } from "./TrendCharts";
import { trendWindow } from "../lib/dateWindow";
import { dailyAverages } from "../lib/trendParser";

const temp: Measurement = {
  stationId: "S1",
  parameterCode: "00010",
  parameterName: "Water temperature",
  value: 18.1,
  unit: "°C",
  collectedAt: new Date("2026-11-02T01:45:00Z"),
  sourceUrl: "https://waterdata.usgs.gov/monitoring-location/S1/",
};

const retrieved = new Date("2026-11-29T22:00:00Z");

const heron: SpeciesObservation = {
  taxonId: 2,
  commonName: "Great Blue Heron",
  scientificName: "Ardea herodias",
  organismType: "Bird",
  imageUrl: null,
  status: { taxonId: 2, statusCode: "G5", statusLabel: "Secure", source: "NatureServe" },
};

describe("MeasurementCards", () => {
  it("labels older readings separately from unavailable values and preserves the source and date", () => {
    const html = renderToStaticMarkup(<MeasurementCards stationName="Bay" measurements={[temp]} now={retrieved} />);
    expect(html).toContain("Last recorded");
    expect(html).toContain("18.1");
    expect(html).toContain("Nov 1, 2026");
    expect(html).toContain("text-3xl");
    expect(html.split("Not available").length - 1).toBe(3);
    const fresh = renderToStaticMarkup(<MeasurementCards stationName="Bay" measurements={[temp]} now={temp.collectedAt} />);
    expect(fresh).not.toContain("Last recorded");
    expect(fresh).toContain("Measured");
  });
  it("shows the value, unit, time and source link for an available reading", () => {
    const html = renderToStaticMarkup(<MeasurementCards stationName="Test Station" measurements={[temp]} />);
    expect(html).toContain("18.1");
    expect(html).toContain("°C");
    expect(html).toContain("Nov 1, 2026"); // Pacific time of the original timestamp
    expect(html).toContain("waterdata.usgs.gov");
  });

  it("shows 'Not available' for a missing reading, never zero", () => {
    const html = renderToStaticMarkup(<MeasurementCards stationName="Test Station" measurements={[temp]} />);
    expect(html).toContain("Not available");
    expect(html).not.toContain("0 mg/L");
  });

  it("shows every parameter as not available when there are no readings", () => {
    const html = renderToStaticMarkup(<MeasurementCards stationName="Test Station" measurements={[]} />);
    expect(html.split("Not available").length - 1).toBe(4);
  });
});

describe("WildlifePanel", () => {
  it("shows failed lookups distinctly from missing conservation records", () => {
    const html = renderToStaticMarkup(<WildlifePanel stationName="Bay" species={[{ ...heron, status: null, statusUnavailable: true }]} notice={null} retrievedAt={retrieved} />);
    expect(html).toContain("The lookup failed");
    expect(html).not.toContain("No conservation status on record");
  });
  it("shows names, type and conservation status", () => {
    const html = renderToStaticMarkup(<WildlifePanel stationName="Test Station" species={[heron]} notice={null} retrievedAt={retrieved} />);
    expect(html).toContain("Great Blue Heron");
    expect(html).toContain("Ardea herodias");
    expect(html).toContain("Secure (G5)");
    expect(html).toContain("NatureServe");
  });

  it("shows when the sightings were retrieved and that plants are included", () => {
    const html = renderToStaticMarkup(<WildlifePanel stationName="Test Station" species={[heron]} notice={null} retrievedAt={retrieved} />);
    expect(html).toContain("Retrieved Nov 29, 2026");
    expect(html).toContain("animals and plants");
  });

  it("still shows a species with no image or conservation status", () => {
    const bare: SpeciesObservation = { ...heron, commonName: null, status: null };
    const html = renderToStaticMarkup(<WildlifePanel stationName="Test Station" species={[bare]} notice={null} retrievedAt={retrieved} />);
    expect(html).toContain("Ardea herodias");
    expect(html).toContain("No conservation status on record");
    expect(html).not.toContain("<img");
  });

  it("groups animals and plants under their own headings", () => {
    const plant: SpeciesObservation = {
      ...heron,
      taxonId: 3,
      commonName: "Pickleweed",
      scientificName: "Salicornia pacifica",
      organismType: "Plant",
    };
    const html = renderToStaticMarkup(
      <WildlifePanel stationName="Test Station" species={[heron, plant]} notice={null} retrievedAt={retrieved} />,
    );
    expect(html).toContain(">Animals<");
    expect(html).toContain(">Plants<");
    expect(html.indexOf("Great Blue Heron") < html.indexOf("Pickleweed")).toBe(true);
  });

  it("shows words with the status colour, never colour alone", () => {
    const html = renderToStaticMarkup(
      <WildlifePanel
        stationName="Test Station"
        species={[{ ...heron, status: { taxonId: 2, statusCode: "G2", statusLabel: "Imperiled", source: "NatureServe" } }]}
        notice={null}
        retrievedAt={retrieved}
      />,
    );
    expect(html).toContain("Imperiled (G2)");
    expect(html).toContain("Conservation status:");
  });

  it("shows an empty message when there are no sightings", () => {
    const html = renderToStaticMarkup(<WildlifePanel stationName="Test Station" species={[]} notice={null} retrievedAt={retrieved} />);
    expect(html).toContain("No recent sightings");
  });

  it("shows a notice above the species when part of the data failed", () => {
    const html = renderToStaticMarkup(
      <WildlifePanel stationName="Test Station" species={[heron]} notice="Conservation status data is currently unavailable." retrievedAt={retrieved} />,
    );
    expect(html).toContain('role="status"');
    expect(html).toContain("Conservation status data is currently unavailable.");
    expect(html).toContain("Great Blue Heron");
  });
});

it("provides a seven-day accessible table and an insufficient-data message for sparse trends", () => {
  const window = trendWindow(retrieved);
  const series = dailyAverages({ ...temp, seriesId: "s1" }, [], window);
  const html = renderToStaticMarkup(<TrendCharts stationName="Bay" trends={{ window, series: [series] }} />);
  expect(html).toContain("Insufficient data");
  expect(html).toContain("<table");
  expect(html).toContain('scope="row"');
  expect(html.split("Not available").length - 1).toBe(7);
});

describe("FallbackNotice", () => {
  it("is announced to screen readers and shows its message as text", () => {
    const html = renderToStaticMarkup(<FallbackNotice message="Wildlife data is currently unavailable." />);
    expect(html).toContain('role="status"');
    expect(html).toContain("Wildlife data is currently unavailable.");
  });
});
