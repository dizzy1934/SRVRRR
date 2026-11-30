"use client";

import { useRouter } from "next/navigation";
import { useCallback, useOptimistic, useTransition } from "react";
import { stationUrl } from "../lib/stationUrl";
import type { MonitoringStation } from "../lib/types";
import { StationList } from "./StationList";
import { StationMap } from "./StationMap";

export function StationNavigation({ stations, query, selectedId }: {
  stations: MonitoringStation[]; query: string; selectedId: string | null;
}) {
  const router = useRouter();
  const [optimisticId, selectOptimistically] = useOptimistic(selectedId);
  const [pending, startTransition] = useTransition();
  const select = useCallback((id: string) => {
    startTransition(() => {
      selectOptimistically(id);
      router.push(stationUrl(id, query), { scroll: false });
    });
  }, [query, router, selectOptimistically]);
  return (
    <>
      <StationList stations={stations} query={query} selectedId={optimisticId} onSelect={select}
        map={<StationMap stations={stations} selectedId={optimisticId} onSelect={select} />} />
      <p role="status" className="mt-2 text-sm text-bay">
        {pending ? `Loading ${stations.find((s) => s.stationId === optimisticId)?.name ?? "station"}…` : ""}
      </p>
    </>
  );
}
