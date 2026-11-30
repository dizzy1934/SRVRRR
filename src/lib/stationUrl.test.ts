import { stationUrl } from "./stationUrl";

it("preserves and encodes search text in station navigation URLs", () => {
  const url = new URL(stationUrl("USGS-A&B", "bay & pier"), "https://example.test");
  expect(url.searchParams.get("station")).toBe("USGS-A&B");
  expect(url.searchParams.get("q")).toBe("bay & pier");
  expect(stationUrl("A", "")).toBe("/?station=A");
});
