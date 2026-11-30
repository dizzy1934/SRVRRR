import { formatPacific } from "../lib/formatTime";
import { Suspense } from "react";
import { formatDateWindow } from "../lib/dateWindow";
import { DataResult, DateWindow, Sightings, SpeciesObservation } from "../lib/types";
import { NatureServeResponse, parseStatus } from "../lib/wildlifeParser";
import { FallbackNotice } from "./FallbackNotice";
import { RadiusLabel } from "./UnitControl";

interface WildlifePanelProps {
  stationName: string;
  species: SpeciesObservation[];
  // Set when part of the data (such as conservation status) could not load.
  notice: string | null;
  // When these sightings were retrieved (the saved time if saved data is shown).
  retrievedAt: Date;
  window?: DateWindow;
  groupWindows?: Sightings["groupWindows"];
  ranks?: Promise<DataResult<NatureServeResponse>>;
}

// Badge colors group NatureServe ranks, and the badge always says the rank in words too.
function badgeClass(statusCode: string): string {
  if (statusCode === "G1" || statusCode === "G2" || statusCode === "GH" || statusCode === "GX") {
    return "bg-[#f9e1dc] text-[#8a2412]"; // imperiled or worse
  }
  if (statusCode === "G3") return "bg-[#fbf0d5] text-[#6b4a06]"; // vulnerable
  return "bg-[#e4f1e6] text-[#1f5130]"; // apparently secure or secure
}

function StatusBadge({ s }: { s: SpeciesObservation }) {
  if (s.statusUnavailable) return <span className="text-ink/75">Conservation status unavailable. The lookup failed.</span>;
  return s.status ? (
    <>
      <span className="sr-only">Conservation status: </span>
      <span className={`rounded-xl px-2.5 py-0.5 font-bold ${badgeClass(s.status.statusCode)}`}>
        {s.status.statusLabel} ({s.status.statusCode})
      </span>{" "}<span className="text-ink/75">{s.status.source}</span>
    </>
  ) : <span className="text-ink/75">No conservation status on record. This does not mean the species is not at risk.</span>;
}

async function ResolvedStatus({ s, ranks }: { s: SpeciesObservation; ranks: Promise<DataResult<NatureServeResponse>> }) {
  const result = await ranks;
  return <StatusBadge s={{ ...s, status: parseStatus(result.data.results, s), statusUnavailable: result.unavailable }} />;
}

async function RankNotice({ ranks }: { ranks: Promise<DataResult<NatureServeResponse>> }) {
  const result = await ranks;
  return result.message ? <FallbackNotice className="mt-3 text-sm" message={result.message} /> : null;
}

function SpeciesCard({ s, ranks }: { s: SpeciesObservation; ranks?: Promise<DataResult<NatureServeResponse>> }) {
  return (
    <li className="flex gap-4 rounded-2xl bg-white p-4 ring-1 ring-marsh/20">
      {s.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={s.imageUrl}
          alt={s.commonName ?? s.scientificName}
          width={80}
          height={80}
          className="h-20 w-20 shrink-0 rounded-xl object-cover"
        />
      ) : (
        <div aria-hidden="true" className="h-20 w-20 shrink-0 rounded-xl bg-mist" />
      )}
      <div className="min-w-0">
        <h4 className="font-display text-lg font-semibold leading-snug text-bay">
          {s.commonName ?? s.scientificName}
        </h4>
        <p className="text-sm italic text-ink/75">{s.scientificName}</p>
        <p className="mt-1 text-sm">{s.organismType}</p>
        <p className="mt-2 text-sm">
          {ranks ? <Suspense fallback={<span className="text-ink/75">Loading conservation status&hellip;</span>}>
            <ResolvedStatus s={s} ranks={ranks} />
          </Suspense> : <StatusBadge s={s} />}
        </p>
        <p className="mt-2 text-sm">
          <a
            href={`https://www.inaturalist.org/taxa/${s.taxonId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-tide underline underline-offset-2 hover:text-bay"
          >
            Source: iNaturalist
          </a>
        </p>
      </div>
    </li>
  );
}

function SpeciesGroup({ title, items, window, ranks }: {
  title: string; items: SpeciesObservation[]; window?: DateWindow; ranks?: Promise<DataResult<NatureServeResponse>>;
}) {
  if (items.length === 0 && !window) return null;
  return (
    <div className="mt-5">
      <h3 className="font-display text-lg font-semibold text-marsh">{title}</h3>
      {window && <p className="mt-1 text-sm text-ink/75">Observed {formatDateWindow(window)}.</p>}
      {items.length === 0 && <p className="mt-2 text-sm text-ink/75">No sightings available for this group in the displayed date range.</p>}
      <ul className="mt-3 grid gap-4 sm:grid-cols-2">
        {items.map((s) => (
          <SpeciesCard key={s.taxonId} s={s} ranks={ranks} />
        ))}
      </ul>
    </div>
  );
}

export function WildlifePanel({ stationName, species, notice, retrievedAt, window, groupWindows, ranks }: WildlifePanelProps) {
  const plants = species.filter((s) => s.organismType === "Plant");
  const animals = species.filter((s) => s.organismType !== "Plant");

  return (
    <section aria-labelledby="wildlife-heading">
      <h2 id="wildlife-heading" className="font-display text-2xl font-bold text-bay">
        Wildlife seen near {stationName}
      </h2>
      <p className="mt-1 max-w-prose text-sm text-ink/75">
        Research-grade community sightings of animals and plants from iNaturalist within <RadiusLabel />. This is
        not a complete list of the species that live here. Retrieved {formatPacific(retrievedAt)}.
      </p>
      {window && <p className="mt-1 text-sm text-ink/75">Observation search: {formatDateWindow(window)}.</p>}

      {notice && <FallbackNotice className="mt-3 text-sm" message={notice} />}
      {ranks && <Suspense fallback={null}><RankNotice ranks={ranks} /></Suspense>}

      {species.length === 0 && (
        <p className="mt-4 text-ink/75">No recent sightings found near this station.</p>
      )}
      <SpeciesGroup title="Animals" items={animals} window={groupWindows?.animals ?? window} ranks={ranks} />
      <SpeciesGroup title="Plants" items={plants} window={groupWindows?.plants ?? window} ranks={ranks} />
    </section>
  );
}
