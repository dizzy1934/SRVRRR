// Deterministic external providers, including requests that exceed the app's
// five-second timeout. These fixtures are only started by Playwright.
import { createServer } from "node:http";

const ids = ["USGS-11162765", "USGS-374811122235001", "USGS-374938122251801", "USGS-373015122071000"];
const latitudes = [37.5844, 37.8031, 37.8272, 37.5042];
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1:3999");
  const send = (data) => { if (!res.destroyed) { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(data)); } };
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  if (url.pathname === "/") return send({ ready: true });
  if (url.pathname.startsWith("/ranks")) {
    await wait(6000);
    return send({ results: [] });
  }
  if (url.pathname.startsWith("/inat")) {
    const plant = url.searchParams.get("iconic_taxa") === "Plantae";
    const index = latitudes.indexOf(Number(url.searchParams.get("lat")));
    return send({ results: [{ count: 2, taxon: {
      id: 100 + index * 2 + Number(plant), name: plant ? "Salicornia pacifica" : "Ardea herodias",
      preferred_common_name: plant ? "Fixture Pickleweed" : "Fixture Heron", iconic_taxon_name: plant ? "Plantae" : "Aves",
    } }] });
  }
  if (url.pathname.startsWith("/usgs")) {
    const id = url.searchParams.get("monitoring_location_id");
    const index = ids.indexOf(id);
    const feature = (code, value, time) => ({ properties: {
      monitoring_location_id: id, parameter_code: code, value: String(value), time,
      unit_of_measure: code === "00010" ? "degC" : "_FNU", time_series_id: `sensor-${id}-${code}`,
    } });
    if (url.pathname.includes("latest-continuous")) {
      await wait(index === 0 ? 1300 : 50);
      return send({ features: [feature("00010", 18.1 + index, new Date(Date.now() - 3600000).toISOString()),
        feature("63680", 3, "2020-01-01T12:00:00Z")] });
    }
    if (index === 0 || index === 3) await wait(6000);
    const code = url.searchParams.get("parameter_code");
    const start = Date.parse(url.searchParams.get("datetime").split("/")[0]);
    return send({ features: [0, 1, 3, 6].map((day) => feature(code, 15 + day,
      new Date(start + day * 86400000 + 3600000).toISOString())) });
  }
  res.statusCode = 404;
  send({ error: "Unknown fixture" });
});
server.listen(3999, "127.0.0.1");
