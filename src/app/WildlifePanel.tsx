import { formatPacific } from "../lib/formatTime";
import { SpeciesObservation } from "../lib/types";
import { FallbackNotice } from "./FallbackNotice";

interface WildlifePanelProps {
  stationName: string;
  species: SpeciesObservation[];
  // Set when part of the data (such as conservation status) could not load.
  notice: string | null;
  // When these sightings were retrieved (the saved time if saved data is shown).
  retrievedAt: Date;
}

// Badge colors group NatureServe ranks, and the badge always says the rank in words too.
function badgeClass(statusCode: string): string {
  if (statusCode === "G1" || statusCode === "G2" || statusCode === "GH" || statusCode === "GX") {
    return "bg-[#f9e1dc] text-[#8a2412]"; // imperiled or worse
  }
  if (statusCode === "G3") return "bg-[#fbf0d5] text-[#6b4a06]"; // vulnerable
  return "bg-[#e4f1e6] text-[#1f5130]"; // apparently secure or secure
}

function SpeciesCard({ s }: { s: SpeciesObservation }) {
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
          {s.status ? (
            <>
              <span className="sr-only">Conservation status: </span>
              <span className={`rounded-full px-2.5 py-0.5 font-bold ${badgeClass(s.status.statusCode)}`}>
                {s.status.statusLabel} ({s.status.statusCode})
              </span>{" "}
              <span className="text-ink/75">{s.status.source}</span>
            </>
          ) : (
            <span className="text-ink/75">
              No conservation status on record. This does not mean the species is not at risk.
            </span>
          )}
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

function SpeciesGroup({ title, items }: { title: string; items: SpeciesObservation[] }) {
  if (items.length === 0) return null;
  return (
    <div className="mt-5">
      <h3 className="font-display text-lg font-semibold text-marsh">{title}</h3>
      <ul className="mt-3 grid gap-4 sm:grid-cols-2">
        {items.map((s) => (
          <SpeciesCard key={s.taxonId} s={s} />
        ))}
      </ul>
    </div>
  );
}

export function WildlifePanel({ stationName, species, notice, retrievedAt }: WildlifePanelProps) {
  const plants = species.filter((s) => s.organismType === "Plant");
  const animals = species.filter((s) => s.organismType !== "Plant");

  return (
    <section aria-labelledby="wildlife-heading">
      <h2 id="wildlife-heading" className="font-display text-2xl font-bold text-bay">
        Wildlife seen near {stationName}
      </h2>
      <p className="mt-1 max-w-prose text-sm text-ink/75">
        Community sightings of animals and plants from iNaturalist within about 5 km. This is
        not a complete list of the species that live here. Retrieved {formatPacific(retrievedAt)}.
      </p>

      {notice && <FallbackNotice className="mt-3 text-sm" message={notice} />}

      {species.length === 0 ? (
        <p className="mt-4 text-ink/75">No recent sightings found near this station.</p>
      ) : (
        <>
          <SpeciesGroup title="Animals" items={animals} />
          <SpeciesGroup title="Plants" items={plants} />
        </>
      )}
    </section>
  );
}
