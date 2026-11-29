import { formatPacific } from "./formatTime";

describe("formatPacific", () => {
  it("shows Pacific time with the zone name", () => {
    // 01:45 UTC on Nov 2 is still Nov 1 in California
    expect(formatPacific(new Date("2026-11-02T01:45:00Z"))).toContain("Nov 1, 2026");
    expect(formatPacific(new Date("2026-07-15T20:00:00Z"))).toContain("PDT");
  });

  it("switches to standard time in winter", () => {
    expect(formatPacific(new Date("2026-12-15T20:00:00Z"))).toContain("PST");
  });
});
