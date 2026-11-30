"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import type { MonitoringStation } from "../lib/types";

interface StationMapProps {
  stations: MonitoringStation[];
  selectedId: string | null;
  onSelect: (stationId: string) => void;
}

export function StationMap({ stations, selectedId, onSelect }: StationMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const current = useRef({ stations, selectedId, onSelect });
  const update = useRef<(() => void) | null>(null);

  // The map and tile layer live for the lifetime of the navigation panel.
  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    let cancelled = false;
    let map: import("leaflet").Map | undefined;
    (async () => {
      const imported = await import("leaflet");
      const L = imported.default ?? imported;
      if (cancelled) return;
      const instance = L.map(element, { scrollWheelZoom: false }).setView([37.68, -122.3], 9);
      map = instance;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19, attribution: "&copy; OpenStreetMap contributors",
      }).addTo(instance);
      const markers = L.layerGroup().addTo(instance);
      let fitted = false;
      update.current = () => {
        markers.clearLayers();
        instance.invalidateSize();
        const points: [number, number][] = [];
        for (const station of current.current.stations) {
          const point: [number, number] = [station.latitude, station.longitude];
          points.push(point);
          const selected = station.stationId === current.current.selectedId;
          const marker = L.circleMarker(point, {
            radius: selected ? 11 : 8, color: selected ? "#b93a1d" : "#0e4a5a",
            fillColor: selected ? "#e9774f" : "#5fb4c2", fillOpacity: 0.85, weight: 2,
          }).addTo(markers);
          marker.bindTooltip(station.name);
          marker.on("click", (event: import("leaflet").LeafletMouseEvent) => {
            // Nearby circles can overlap at Bay-wide zoom. Resolve the closest
            // station to the click rather than letting SVG paint order win.
            const clicked = instance.latLngToLayerPoint(event.latlng);
            const nearest = current.current.stations.reduce((best, candidate) => {
              const distance = (s: MonitoringStation) => clicked.distanceTo(instance.latLngToLayerPoint([s.latitude, s.longitude]));
              return distance(candidate) < distance(best) ? candidate : best;
            }, station);
            current.current.onSelect(nearest.stationId);
          });
        }
        if (!fitted && points.length) {
          if (points.length === 1) instance.setView(points[0], 11);
          else instance.fitBounds(points, { padding: [30, 30] });
          fitted = true;
        }
      };
      update.current();
    })();
    return () => {
      cancelled = true;
      update.current = null;
      map?.remove();
    };
  }, []);

  useEffect(() => {
    current.current = { stations, selectedId, onSelect };
    update.current?.();
  }, [stations, selectedId, onSelect]);

  return (
    <section aria-label="Map of monitoring stations" className={stations.length ? "mt-4" : "hidden"}>
      <div ref={containerRef} role="application"
        aria-label="Station map. Use the station list below to choose a station with the keyboard."
        className="isolate h-64 w-full overflow-hidden rounded-2xl ring-1 ring-tide/25" />
      <p className="mt-1 text-sm text-ink/75">Click a marker to see that station&rsquo;s data, or use the list below.</p>
    </section>
  );
}
