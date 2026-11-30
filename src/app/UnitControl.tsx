"use client";

import { useSyncExternalStore } from "react";
import { radiusLabel, readUnitPreference, saveUnitPreference, UnitSystem } from "../lib/units";

const CHANGE_EVENT = "bay-units-change";
let sessionPreference: UnitSystem | undefined;

function subscribe(onChange: () => void) {
  const storageChanged = () => { sessionPreference = undefined; onChange(); };
  window.addEventListener("storage", storageChanged);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", storageChanged);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

function snapshot(): UnitSystem {
  if (sessionPreference) return sessionPreference;
  try { return readUnitPreference(window.localStorage); } catch { return "metric"; }
}

export function useUnitSystem(): UnitSystem {
  return useSyncExternalStore(subscribe, snapshot, () => "metric");
}

function choose(value: UnitSystem) {
  sessionPreference = value;
  try { saveUnitPreference(value, window.localStorage); } catch { /* Storage may be disabled. */ }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function UnitControl() {
  const units = useUnitSystem();
  return (
    <fieldset className="shrink-0 text-sm">
      <legend className="mb-1 font-bold">Display units</legend>
      <div className="flex gap-1 rounded-xl bg-white/75 p-1 ring-1 ring-tide/25">
        {([ ["metric", "Metric"], ["us", "US customary"] ] as const).map(([value, label]) => (
          <label key={value} className={`cursor-pointer rounded-lg px-2 py-1.5 ${units === value ? "bg-bay text-white" : "text-bay"}`}>
            <input type="radio" name="units" value={value} checked={units === value}
              onChange={() => choose(value)} className="mr-1.5 accent-tide" />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function RadiusLabel() {
  return <span>{radiusLabel(useUnitSystem())}</span>;
}
