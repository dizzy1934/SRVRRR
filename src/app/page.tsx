import { Suspense } from "react";
import { speciesService, stationService, waterQualityService } from "../lib/appServices";
import { FallbackNotice } from "./FallbackNotice";
import { MeasurementCards } from "./MeasurementCards";
import { StationList } from "./StationList";
import { StationMap } from "./StationMap";
import { WildlifePanel } from "./WildlifePanel";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

// An address like ?q=a&q=b gives a list. We keep the first value, and keep it short.
function first(value: string | string[] | undefined): string {
  const text = Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
  return text.slice(0, 100);
}

async function Stations({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const query = first(params.q);
  const selected = first(params.station);
  const stations = await stationService.search(query);
  const selectedId = selected === "" ? null : selected;
  return (
    <StationList
      stations={stations}
      query={query}
      selectedId={selectedId}
      map={<StationMap stations={stations} selectedId={selectedId} />}
    />
  );
}

async function Readings({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const stationId = first(params.station);

  if (stationId === "") {
    return (
      <div className="rounded-3xl border border-dashed border-tide/40 bg-white/60 p-8 text-bay">
        <p className="font-display text-xl font-semibold">Pick a station to begin</p>
        <p className="mt-1 max-w-prose">
          Choose a marker on the map or a name from the list to see how the water is doing and
          who has been spotted nearby.
        </p>
      </div>
    );
  }

  const station = await stationService.getById(stationId);
  if (station === null) {
    return (
      <p className="rounded-2xl bg-white p-5 ring-1 ring-tide/15">
        We couldn&rsquo;t find that station. Please choose one from the list.
      </p>
    );
  }

  const result = await waterQualityService.getMeasurements(station.stationId);

  // Nothing to show: just the message
  if (result.isFallback && result.data.length === 0) {
    return <FallbackNotice message={result.message ?? "Water quality data is currently unavailable."} />;
  }

  // Saved data keeps its original dates; the notice says it may be out of date
  return (
    <>
      {result.isFallback && result.message && <FallbackNotice message={result.message} />}
      <MeasurementCards stationName={station.name} measurements={result.data} />
    </>
  );
}

// Wildlife has its own Suspense boundary and its own failure message, so a
// wildlife outage never hides the water cards (TC-006).
async function Wildlife({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const stationId = first(params.station);
  if (stationId === "") return null;

  const station = await stationService.getById(stationId);
  if (station === null) return null;

  const result = await speciesService.getSpecies(station);

  if (result.isFallback && result.data.length === 0) {
    return <FallbackNotice message={result.message ?? "Wildlife data is currently unavailable."} />;
  }

  return (
    <WildlifePanel
      stationName={station.name}
      species={result.data}
      notice={result.message}
      retrievedAt={result.retrievedAt}
    />
  );
}

export default function Home({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <a
        href="#stations"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2"
      >
        Skip to stations
      </a>

      <header className="hero relative overflow-hidden">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-6 pt-6 text-bay">
          <svg viewBox="0 0 32 20" className="h-5 w-8" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <path d="M2 7c3-4 6-4 9 0s6 4 9 0 6-4 10 0" />
            <path d="M2 15c3-4 6-4 9 0s6 4 9 0 6-4 10 0" />
          </svg>
          <span className="font-display text-lg font-semibold">SF Bay Water Quality Explorer</span>
        </div>

        <div className="mx-auto max-w-6xl px-6 pb-24 pt-10 sm:pt-14">
          <h1 className="max-w-3xl font-display text-4xl font-bold leading-tight tracking-tight text-bay sm:text-6xl">
            How&rsquo;s the Bay doing today?
          </h1>
          <p className="mt-5 max-w-xl text-lg">
            Pick a monitoring station to see its latest water measurements, what they mean for the
            animals and plants that live here, and who has been spotted nearby.
          </p>
          <p className="mt-3 max-w-xl text-sm text-ink/75">
            This site is for education and exploration. It does not say whether water is safe for
            drinking, swimming, or fishing.
          </p>
        </div>

        <svg
          viewBox="0 0 1440 90"
          preserveAspectRatio="none"
          className="absolute inset-x-0 bottom-0 h-16 w-full"
          aria-hidden="true"
        >
          <path d="M0 48 C240 92 480 4 720 44 C960 84 1200 12 1440 50 L1440 90 L0 90 Z" fill="#1f7a8c" fillOpacity="0.14" />
          <path d="M0 62 C260 24 520 88 780 58 C1040 28 1240 80 1440 56 L1440 90 L0 90 Z" fill="#f2f7f8" />
        </svg>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-8 px-6 pb-16 lg:grid-cols-[minmax(0,23rem)_minmax(0,1fr)]">
        <aside id="stations" className="lg:sticky lg:top-6 lg:self-start">
          <Suspense fallback={<p className="text-ink/70">Loading stations&hellip;</p>}>
            <Stations searchParams={searchParams} />
          </Suspense>
        </aside>

        <div className="min-w-0 space-y-10">
          <Suspense fallback={<p className="text-ink/70">Loading measurements&hellip;</p>}>
            <Readings searchParams={searchParams} />
          </Suspense>

          <Suspense fallback={<p className="text-ink/70">Loading wildlife&hellip;</p>}>
            <Wildlife searchParams={searchParams} />
          </Suspense>
        </div>
      </main>

      <footer className="border-t border-tide/15 bg-white/60">
        <div className="mx-auto max-w-6xl px-6 py-6 text-sm text-ink/75">
          <p>
            Water data from the U.S. Geological Survey. Wildlife sightings from iNaturalist
            community observations. Conservation status from NatureServe. Map &copy; OpenStreetMap
            contributors.
          </p>
          <p className="mt-1">Built by Team SRVRRR for CMPE 131.</p>
        </div>
      </footer>
    </>
  );
}
