import stations from "./stations.json";

// Checks the station list itself, so a typo in stations.json is caught by npm test.
describe("stations.json", () => {
  it("has more than one station, as the PRD's 'select few' locations requires", () => {
    expect(stations.length).toBeGreaterThan(1);
  });

  it("has unique ids", () => {
    const ids = stations.map((s) => s.stationId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("uses the USGS-<number> id format and has a name and source", () => {
    for (const s of stations) {
      expect(/^USGS-\d{8,15}$/.test(s.stationId)).toBe(true);
      expect(s.name.trim()).not.toBe("");
      expect(s.dataSource).toBe("USGS");
    }
  });

  it("has coordinates inside the San Francisco Bay area", () => {
    for (const s of stations) {
      expect(s.latitude > 37.0 && s.latitude < 38.5).toBe(true);
      expect(s.longitude > -123.0 && s.longitude < -121.5).toBe(true);
    }
  });
});
