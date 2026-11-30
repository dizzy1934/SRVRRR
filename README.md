# SF Bay Water Quality Explorer

A public web app that shows recent water-quality measurements from San Francisco Bay
monitoring stations, with plain-language explanations. Built by Team SRVRRR for CMPE 131.

Live alpha: https://srvrrr.vercel.app

This site is for education and exploration. It does not say whether water is safe for
drinking, swimming, or fishing.

## Run it locally

You need Node.js 20 or newer and Git.

```bash
git clone https://github.com/dizzy1934/SRVRRR.git
cd SRVRRR
npm ci
npm run dev
```

Open http://localhost:3000. Click a station to load its latest measurements.

No API keys or environment variables are needed for local development. Optional server-only `USGS_API_URL`, `INATURALIST_API_URL`, and `NATURESERVE_API_URL` overrides are used by the browser test fixtures. On Vercel, snapshots use Runtime Cache automatically; local development uses memory.

## Useful commands

- `npm run dev` starts the development server
- `npm run build` makes a production build (the same step Vercel runs)
- `npm test` runs the Jest unit tests (no live services are called)
- `npx tsc --noEmit` checks the TypeScript for errors (run the build once to generate Next.js route types)
- `npm run lint` runs ESLint
- `npm run build && npm run test:e2e` runs desktop and mobile browser regression tests using installed Google Chrome and local provider fixtures

## How it works

1. The page (`src/app`) reads the station and search text from the address.
2. `StationService` finds stations in `src/lib/data/stations.json`.
3. `WaterQualityService` fetches the newest USGS reading per parameter, retaining its sensor series. Readings older than 24 hours say **Last recorded**; missing values have a separate unavailable state.
4. History loads in its own streaming boundary. Temperature and turbidity show daily means for the last seven complete Pacific calendar days, from the same sensors as the cards. Missing days remain gaps; every chart has an accessible daily table.
5. `SpeciesService` fetches animals and plants in parallel within 5 km for the past 30 Pacific calendar days, including today, using research-grade iNaturalist observations. Each successful group is usable independently. The panel shows its observation date range and retrieval time.
6. Sightings stream before conservation ranks. A shared exact-scientific-name NatureServe batch fills the badges afterward. Missing records, pending lookups, failed lookups, and saved ranks have distinct states.
7. Map markers and list links share navigation URLs and preserve the search query. Selection feedback is immediate, the map keeps its zoom, and each data section resets its streaming boundary when the station changes.
8. The keyboard-accessible Metric / US customary control defaults to metric and remembers the browser preference. It converts temperature cards and charts, and the wildlife radius, without another request. FNU, mg/L, and pH retain their reported units.
9. `FallbackService` reuses validated successful results through Vercel Runtime Cache with a memory fallback. Fresh lifetimes are two minutes for latest readings, one hour for trends, 30 minutes for each sightings group, and 24 hours for rank name sets. Fresh hits must match the requested date window. Concurrent identical requests share one load per server instance. Successful snapshots remain available for provider failures for at most seven days, retaining their original dates and a saved-data notice. Each external provider request aborts after five seconds; cache operations have a shorter timeout.

## Project layout

- `src/app` page and display components (`StationMap.tsx` is the Leaflet map; colors and fonts are set in `globals.css` and `layout.tsx`)
- `src/lib/types.ts` shared types
- `src/lib/apiClient.ts` outbound requests with a 5-second timeout and typed errors
- `src/lib/usgsParser.ts` and `parameters.ts` turn USGS readings into measurements
- `src/lib/wildlifeParser.ts` turns iNaturalist and NatureServe responses into species and status
- `src/lib/services` station, water-quality, and fallback services
- `src/lib/repositories` station and explanation lookups, and the Runtime Cache / memory snapshot store
- `src/lib/dateWindow.ts`, `trendParser.ts`, and `units.ts` Pacific calendar windows, daily means, and display conversion
- `e2e` browser regression scenarios and deterministic external provider fixtures
- `src/lib/data` stations and explanation text (`stationData.test.ts` checks the station list)

## Tests

`npm test` runs service, parser, cache, and UI tests without calling live providers. Coverage includes stale and missing readings, sensor matching, Pacific midnight and daylight-saving transitions, gaps, unit persistence (including blocked storage), partial wildlife failures, exact-name rank batching, independent data loading, fresh-cache reuse, remote serialization, cache outages, and seven-day fallback expiry.

`npm run build && npm run test:e2e` runs Playwright against a local production build and controlled provider fixtures at desktop (1440 × 1000) and mobile (390 × 844) sizes. Google Chrome must be installed. The suite verifies all four direct station links, keyboard selection, query preservation through map and list navigation, map identity and zoom, temperature/chart/radius unit switching, persistence across reloads, rapid station changes, and visible readings/sightings while rank and history calls exceed the five-second timeout. It checks the three-second data-display target and one-second warm selection target against these local fixtures. It does not establish Vercel or live-provider timing guarantees.

For deployment performance verification, measure the time to visible measurements and sightings separately from history and ranks, on both cold and warm Vercel requests. No production deployment is required for local verification.

## Known limitations (beta)

- Four stations are configured (San Mateo Bridge, Pier 17, Alcatraz Island, Dumbarton Bridge). Not every station reports every measurement. Missing measurements show "Not available"; historical readings retain their values and say "Last recorded".
- Where a station has two sensors for one parameter, the app selects the newest reading (with a stable series-ID tie break). Its trend uses that exact series. If the latest response has no series ID, the app leaves the trend unavailable rather than combining sensors.
- Wildlife shows up to 10 animals and four plants for the displayed observation date range. It is not a complete species list and favors commonly reported species. A missing NatureServe record does not mean a species is not at risk. Exact primary scientific names are matched, so synonyms or renamed species may show no status.
- The USGS, iNaturalist, and NatureServe integrations were checked locally against live responses on Nov 29, 2026. Those requests needed no API key. NatureServe batches use its 100-record page limit.
- Local memory snapshots are lost when the process restarts. On Vercel, Runtime Cache snapshots can survive server restarts and deployments; Runtime Cache remains a best-effort cache, so a provider outage before any successful snapshot may show unavailable data.
- The page is light-only (no dark theme). Fonts (Bricolage Grotesque and Atkinson Hyperlegible) load from Google Fonts at build time.
- The map uses OpenStreetMap tiles and needs an internet connection. Keyboard and screen-reader users can choose stations from the accompanying list.
