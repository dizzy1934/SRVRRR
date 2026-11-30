import Link from "next/link";
import type { ReactNode } from "react";
import { MonitoringStation } from "../lib/types";
import { stationUrl } from "../lib/stationUrl";

interface StationListProps {
  stations: MonitoringStation[];
  query: string;
  selectedId: string | null;
  // The map sits between the search box and the list.
  map?: ReactNode;
  onSelect?: (stationId: string) => void;
}

export function StationList({ stations, query, selectedId, map, onSelect }: StationListProps) {
  return (
    <section
      aria-labelledby="stations-heading"
      className="rounded-3xl bg-white p-5 ring-1 ring-tide/15"
    >
      <h2 id="stations-heading" className="font-display text-xl font-semibold text-bay">
        Monitoring stations
      </h2>

      <form method="get" className="mt-3 flex gap-2">
        <label htmlFor="q" className="sr-only">
          Search stations by name
        </label>
        <input
          id="q"
          name="q"
          type="search"
          defaultValue={query}
          placeholder="Search stations"
          className="min-w-0 flex-1 rounded-xl border border-tide/30 bg-fog px-3 py-2 placeholder:text-ink/60"
        />
        {selectedId && <input type="hidden" name="station" value={selectedId} />}
        <button
          type="submit"
          className="rounded-xl bg-bay px-4 py-2 font-bold text-white hover:bg-tide"
        >
          Search
        </button>
      </form>

      {map}

      {stations.length === 0 ? (
        <p className="mt-4">No stations match &ldquo;{query}&rdquo;.</p>
      ) : (
        <ul className="mt-4 space-y-2">
          {stations.map((station) => {
            const isSelected = station.stationId === selectedId;
            return (
              <li key={station.stationId}>
                <Link
                  href={stationUrl(station.stationId, query)}
                  scroll={false}
                  prefetch={false}
                  onNavigate={onSelect ? (event) => { event.preventDefault(); onSelect(station.stationId); } : undefined}
                  aria-current={isSelected ? "true" : undefined}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 ${
                    isSelected
                      ? "border-bridge bg-bridge/10 font-bold text-bay"
                      : "border-tide/20 hover:border-tide/50 hover:bg-mist"
                  }`}
                >
                  <span>{station.name}</span>
                  {isSelected && (
                    <span className="shrink-0 rounded-full bg-bridge px-2 py-0.5 text-xs font-bold text-white">
                      Viewing
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
