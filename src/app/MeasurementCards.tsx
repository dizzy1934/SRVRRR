"use client";

import { formatPacific } from "../lib/formatTime";
import { PARAMETERS } from "../lib/parameters";
import { Measurement } from "../lib/types";
import { displayMeasurement, isOlderReading } from "../lib/units";
import { useUnitSystem } from "./UnitControl";

interface MeasurementCardsProps {
  stationName: string;
  measurements: Measurement[];
  now?: Date;
}

// A small drawing for each measurement, so a card can be recognized at a glance.
function ParameterIcon({ code }: { code: string }) {
  const common = {
    viewBox: "0 0 24 24",
    className: "h-6 w-6",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (code) {
    case "00010": // thermometer
      return (
        <svg {...common}>
          <path d="M14 14.8V5a2 2 0 1 0-4 0v9.8a4 4 0 1 0 4 0Z" />
          <path d="M12 9v7" />
        </svg>
      );
    case "63680": // haze
      return (
        <svg {...common}>
          <path d="M7 15a4 4 0 0 1 .6-7.95A5 5 0 0 1 17.3 9 3.5 3.5 0 0 1 17 16" />
          <path d="M5 19h14M8 22h8" />
        </svg>
      );
    case "00300": // bubbles
      return (
        <svg {...common}>
          <circle cx="9" cy="15" r="4" />
          <circle cx="16.5" cy="8" r="2.5" />
          <circle cx="17" cy="17" r="1.5" />
        </svg>
      );
    default: // pH flask
      return (
        <svg {...common}>
          <path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3" />
          <path d="M7.5 15h9" />
        </svg>
      );
  }
}

export function MeasurementCards({ stationName, measurements, now = new Date() }: MeasurementCardsProps) {
  const units = useUnitSystem();
  return (
    <section aria-labelledby="readings-heading">
      <h2 id="readings-heading" className="font-display text-2xl font-bold text-bay">
        Latest measurements: {stationName}
      </h2>

      <ul className="mt-4 grid gap-4 sm:grid-cols-2">
        {PARAMETERS.map((parameter) => {
          const measurement = measurements.find((m) => m.parameterCode === parameter.code);
          const older = measurement ? isOlderReading(measurement.collectedAt, now) : false;
          const display = measurement ? displayMeasurement(measurement.value, measurement.unit, units) : null;
          return (
            <li
              key={parameter.code}
              className={`rounded-2xl p-5 ${
                older ? "bg-fog ring-1 ring-tide/20" : measurement
                  ? "bg-white ring-1 ring-tide/15"
                  : "border border-dashed border-tide/30 bg-white/50"
              }`}
            >
              <div className="flex items-center gap-3">
                <span
                  className={`flex h-10 w-10 items-center justify-center rounded-full ${
                    measurement ? "bg-mist text-tide" : "bg-fog text-ink/50"
                  }`}
                >
                  <ParameterIcon code={parameter.code} />
                </span>
                <h3 className="font-display text-lg font-semibold text-bay">{parameter.name}</h3>
              </div>

              {measurement ? (
                <>
                  <p className="mt-3">
                    <span className={`font-display font-bold ${older ? "text-3xl text-ink/75" : "text-4xl text-bay"}`}>
                      {display!.value}
                    </span>{" "}
                    <span className="text-lg text-ink/75">{display!.unit}</span>
                  </p>
                  <p className="mt-1 text-sm text-ink/75">
                    {older ? <strong>Last recorded</strong> : "Measured"}{" "}
                    <time dateTime={measurement.collectedAt.toISOString()}>{formatPacific(measurement.collectedAt)}</time>
                  </p>
                  {measurement.explanation && (
                    <div className="mt-3 space-y-1 text-[0.95rem] leading-relaxed">
                      <p className="font-bold">{measurement.explanation.plainLanguage}</p>
                      <p>{measurement.explanation.ecologicalEffect}</p>
                    </div>
                  )}
                  <p className="mt-3 text-sm">
                    <a
                      href={measurement.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-tide underline underline-offset-2 hover:text-bay"
                    >
                      Source: USGS station page
                    </a>
                  </p>
                </>
              ) : (
                <p className="mt-3 text-ink/75">
                  Not available. This station has no current reading for this measurement.
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
