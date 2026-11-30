import { pacificDateKey, pacificMidnight, sightingsWindow, trendWindow, windowDates } from "./dateWindow";

describe("Pacific calendar windows", () => {
  it("ends history before today and includes today in the 30-day sightings window", () => {
    const now = new Date("2026-11-30T07:59:59Z"); // Still Nov 29 in the Bay.
    expect(pacificDateKey(now)).toBe("2026-11-29");
    expect(trendWindow(now)).toEqual({
      startDate: "2026-11-22", endDate: "2026-11-28",
      startAt: "2026-11-22T08:00:00.000Z", endAt: "2026-11-29T08:00:00.000Z",
    });
    expect(sightingsWindow(now)).toMatchObject({ startDate: "2026-10-31", endDate: "2026-11-29" });
    expect(windowDates(trendWindow(now))).toHaveLength(7);
    expect(windowDates(sightingsWindow(now))).toHaveLength(30);
    expect(trendWindow(new Date("2026-11-30T08:00:00Z")).endDate).toBe("2026-11-29");
  });

  it("uses 23-hour and 25-hour days at daylight-saving boundaries", () => {
    expect(pacificMidnight("2026-03-08").toISOString()).toBe("2026-03-08T08:00:00.000Z");
    expect(pacificMidnight("2026-03-09").toISOString()).toBe("2026-03-09T07:00:00.000Z");
    expect(pacificMidnight("2026-11-01").toISOString()).toBe("2026-11-01T07:00:00.000Z");
    expect(pacificMidnight("2026-11-02").toISOString()).toBe("2026-11-02T08:00:00.000Z");
  });
});
