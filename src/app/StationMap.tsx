"use client";

// Station map (SFDS 6.2 Station Map): one selectable marker per station, with zoom
// and pan. Selecting a marker loads that station, the same as clicking it in the
// list. The text list below the map stays the keyboard and screen-reader route.

import "leaflet/dist/leaflet.css";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import type { MonitoringStation } from "../lib/types";

interface StationMapProps {
  stations: MonitoringStation[];
  selectedId: string | null;
}

export function StationMap({ stations, selectedId }: StationMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const router = useRouter();

  useEffect(() => {
    const element = containerRef.current;
    if (element === null || stations.length === 0) return;

    let cancelled = false;
    let map: import("leaflet").Map | undefined;

    (async () => {
      // Leaflet needs the browser, so it is loaded here and never on the server.
      const imported = await import("leaflet");
      const L = (imported as { default?: typeof import("leaflet") }).default ?? imported;
      if (cancelled) return;

      map = L.map(element, { scrollWheelZoom: false });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap contributors",
      }).addTo(map);

      const points: [number, number][] = [];
      for (const station of stations) {
        const point: [number, number] = [station.latitude, station.longitude];
        points.push(point);
        const isSelected = station.stationId === selectedId;
        const marker = L.circleMarker(point, {
          radius: isSelected ? 11 : 8,
          color: isSelected ? "#b93a1d" : "#0e4a5a",
          fillColor: isSelected ? "#e9774f" : "#5fb4c2",
          fillOpacity: 0.85,
          weight: 2,
        }).addTo(map);
        marker.bindTooltip(station.name);
        marker.on("click", () => {
          router.push(`/?station=${encodeURIComponent(station.stationId)}`);
        });
      }

      if (points.length === 1) {
        map.setView(points[0], 11);
      } else {
        map.fitBounds(points, { padding: [30, 30] });
      }
    })();

    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [stations, selectedId, router]);

  if (stations.length === 0) return null;

  return (
    <section aria-label="Map of monitoring stations" className="mt-4">
      <div
        ref={containerRef}
        role="application"
        aria-label="Station map. Use the station list below to choose a station with the keyboard."
        className="isolate h-64 w-full overflow-hidden rounded-2xl ring-1 ring-tide/25"
      />
      <p className="mt-1 text-sm text-ink/75">
        Click a marker to see that station&rsquo;s data, or use the list below.
      </p>
    </section>
  );
}
