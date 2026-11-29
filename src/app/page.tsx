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
    <>
      <StationMap stations={stations} selectedId={selectedId} />
      <StationList stations={stations} query={query} selectedId={selectedId} />
    </>
  );
}

async function Readings({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const stationId = first(params.station);

  if (stationId === "") {
    return (
      <p className="mt-8 text-zinc-600 dark:text-zinc-400">
        Select a station to see its latest measurements.
      </p>
    );
  }

  const station = await stationService.getById(stationId);
  if (station === null) {
    return (
      <p className="mt-8">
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
    return <FallbackNotice className="mt-10" message={result.message ?? "Wildlife data is currently unavailable."} />;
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
    <main className="mx-auto max-w-3xl p-6">
      <h1 className="text-3xl font-semibold">SF Bay Water Quality Explorer</h1>
      <p className="mt-2 text-zinc-600 dark:text-zinc-400">
        Explore recent water measurements from San Francisco Bay monitoring stations,
        with plain-language explanations.
      </p>
      <p className="mt-2 text-sm text-zinc-500">
        This site is for education and exploration. It does not say whether water is
        safe for drinking, swimming, or fishing.
      </p>

      <Suspense fallback={<p className="mt-8">Loading stations&hellip;</p>}>
        <Stations searchParams={searchParams} />
      </Suspense>

      <Suspense fallback={<p className="mt-8">Loading measurements&hellip;</p>}>
        <Readings searchParams={searchParams} />
      </Suspense>

      <Suspense fallback={<p className="mt-10">Loading wildlife&hellip;</p>}>
        <Wildlife searchParams={searchParams} />
      </Suspense>
    </main>
  );
}