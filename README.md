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
npm install
npm run dev
```

Open http://localhost:3000. Click a station to load its latest measurements.

No API keys or environment variables are needed to run it. (NatureServe's access terms are unconfirmed; see Known limitations.)

## Useful commands

- `npm run dev` starts the development server
- `npm run build` makes a production build (the same step Vercel runs)
- `npm test` runs the Jest unit tests (no live services are called)
- `npx tsc --noEmit` checks the TypeScript for errors

## How it works

1. The page (`src/app`) reads the station and search text from the address.
2. `StationService` finds stations in `src/lib/data/stations.json`.
3. `WaterQualityService` asks the USGS Water Data API for the station's latest readings
   through `ApiClient`, keeps the newest reading per parameter, and attaches the
   plain-language text from `src/lib/data/explanations.json`.
4. `SpeciesService` asks iNaturalist for animals and plants seen within 5 km of the station, then looks up
   each species' conservation rank in NatureServe. The wildlife panel has its own loading and
   error state, so a wildlife outage never hides the water cards.
5. If a provider is slow or down, `FallbackService` shows the last saved copy of that station's
   data with its original dates and an "may be out of date" notice. If nothing was saved yet, it
   shows a readable message instead of an error. Failures are logged as one line (module,
   provider, fault type, and whether saved data was shown), never with credentials.

## Project layout

- `src/app` page and display components (`StationMap.tsx` is the Leaflet map; colors and fonts are set in `globals.css` and `layout.tsx`)
- `src/lib/types.ts` shared types
- `src/lib/apiClient.ts` outbound requests with a 5-second timeout and typed errors
- `src/lib/usgsParser.ts` and `parameters.ts` turn USGS readings into measurements
- `src/lib/wildlifeParser.ts` turns iNaturalist and NatureServe responses into species and status
- `src/lib/services` station, water-quality, and fallback services
- `src/lib/repositories` station and explanation lookups, and the saved-response cache
- `src/lib/data` stations and explanation text (`stationData.test.ts` checks the station list)

## Tests

`npm test` runs Jest tests (no live API is ever called):

- Unit: `ApiClient` (success, HTTP error, bad JSON, wrong shape, network error, timeout),
  `StationService`, `WaterQualityService`, `SpeciesService`, `FallbackService` (with and without
  saved data, failing cache), `ResponseCache`, the USGS and wildlife parsers, `pickLatest`,
  `ExplanationStore`
- UI components: states of the measurement cards, wildlife panel and fallback notice
  (available, missing, empty, notice)
- Integration (`src/lib/integration.test.ts`): station handoff to water and wildlife, water and
  wildlife failing independently, a hung wildlife request not delaying water, faults reaching
  `FallbackService`, and station changes not mixing data

## Known limitations (beta)

- Four stations are configured (San Mateo Bridge, Pier 17, Alcatraz Island, Dumbarton Bridge). Not every station reports every measurement; USGS lists temperature, conductance and turbidity for the added ones, so dissolved oxygen and pH show "Not available" there too.
- Dissolved oxygen and pH show "Not available" at stations with no current reading.
- Where a station has two sensors for one parameter, the app shows one of them.
- Wildlife shows community sightings of animals (up to 10) and plants (up to 4) within 5 km, with the time they were retrieved. It is not a complete species list, and favors commonly
  reported species. A species with no NatureServe record shows "No conservation status on record",
  which does not mean it is not at risk. Species are matched to NatureServe by scientific name, so
  a renamed species can show no status.
- The iNaturalist and NatureServe response shapes were checked against live responses on
  Nov 26, 2026. Neither needed an API key.
- Saved data for the fallback is kept in server memory, so it is lost when the server restarts and
  only exists after a station has loaded once. A database-backed cache is future work.
- The page is light-only (no dark theme). Fonts (Bricolage Grotesque and Atkinson Hyperlegible) load from Google Fonts at build time.
- The map uses OpenStreetMap tiles and needs an internet connection. It is a click-only extra, so keyboard and screen-reader users choose stations from the list.
