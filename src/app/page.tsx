import { Suspense } from "react";
import { connection } from "next/server";
import { speciesService, stationService, waterQualityService } from "../lib/appServices";
import type { DataResult, Measurement, MonitoringStation } from "../lib/types";
import { FallbackNotice } from "./FallbackNotice";
import { MeasurementCards } from "./MeasurementCards";
import { StationNavigation } from "./StationNavigation";
import { TrendCharts } from "./TrendCharts";
import { UnitControl } from "./UnitControl";
import { WildlifePanel } from "./WildlifePanel";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? (value[0] ?? "") : (value ?? "")).slice(0, 100);
}

async function Stations({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const query = first(params.q);
  return <StationNavigation stations={await stationService.search(query)} query={query} selectedId={first(params.station) || null} />;
}

type LatestResult = Promise<DataResult<Measurement[]>>;

async function Readings({ station, latest }: { station: MonitoringStation; latest: LatestResult }) {
  const result = await latest;
  if (result.unavailable) return <FallbackNotice message={result.message ?? "Water quality data is currently unavailable."} />;
  return (
    <div>
      {result.message && <FallbackNotice message={result.message} />}
      <MeasurementCards stationName={station.name} measurements={result.data} now={new Date()} />
    </div>
  );
}

async function History({ station, latest }: { station: MonitoringStation; latest: LatestResult }) {
  const readings = await latest;
  if (readings.unavailable) return <FallbackNotice message="Trends are unavailable because the station’s sensor information could not load." />;
  const result = await waterQualityService.getTrends(station.stationId, readings.data);
  return <div>
    {result.message && <FallbackNotice message={`Trend history: ${result.message}`} />}
    {!result.unavailable && <TrendCharts stationName={station.name} trends={result.data} />}
  </div>;
}

async function Wildlife({ station }: { station: MonitoringStation }) {
  const result = await speciesService.getSightings(station);
  if (result.unavailable) return <FallbackNotice message={result.message ?? "Wildlife data is currently unavailable."} />;
  const ranks = speciesService.getRanks(result.data.species);
  return <WildlifePanel stationName={station.name} species={result.data.species} notice={result.message}
    retrievedAt={result.retrievedAt} window={result.data.window} groupWindows={result.data.groupWindows} ranks={ranks} />;
}

function Loading({ label }: { label: string }) {
  return <p role="status" className="text-ink/70">Loading {label}&hellip;</p>;
}

async function DataSections({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const stationId = first(params.station);
  if (!stationId) return (
    <div className="rounded-3xl border border-dashed border-tide/40 bg-white/60 p-8 text-bay">
      <p className="font-display text-xl font-semibold">Pick a station to begin</p>
      <p className="mt-1 max-w-prose">Choose a marker on the map or a name from the list to see how the water is doing and who has been spotted nearby.</p>
    </div>
  );
  const station = await stationService.getById(stationId);
  if (!station) return <p role="status" className="rounded-2xl bg-white p-5 ring-1 ring-tide/15">We couldn&rsquo;t find that station. Please choose one from the list.</p>;
  // Freshness and Pacific date windows must be evaluated at request time,
  // including when every resource is a warm in-memory hit.
  await connection();
  const latest = waterQualityService.getMeasurements(station.stationId);
  // A change of station resets each boundary, while the map keeps its identity.
  return <>
    <Suspense key={`${stationId}:readings`} fallback={<Loading label={`measurements for ${station.name}`} />}>
      <Readings station={station} latest={latest} />
    </Suspense>
    <Suspense key={`${stationId}:trends`} fallback={<Loading label={`trends for ${station.name}`} />}>
      <History station={station} latest={latest} />
    </Suspense>
    <Suspense key={`${stationId}:wildlife`} fallback={<Loading label={`wildlife near ${station.name}`} />}>
      <Wildlife station={station} />
    </Suspense>
  </>;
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
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 pt-6 text-bay">
          <div className="flex items-center gap-2"><svg viewBox="0 0 32 20" className="h-5 w-8" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <path d="M2 7c3-4 6-4 9 0s6 4 9 0 6-4 10 0" />
            <path d="M2 15c3-4 6-4 9 0s6 4 9 0 6-4 10 0" />
          </svg>
          <span className="font-display text-lg font-semibold">SF Bay Water Quality Explorer</span></div>
          <UnitControl />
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
          <Suspense fallback={<Loading label="station data" />}>
            <DataSections searchParams={searchParams} />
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
