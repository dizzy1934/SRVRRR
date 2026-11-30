"use client";

import { formatCalendarDate, formatDateWindow } from "../lib/dateWindow";
import type { TrendSeries, Trends } from "../lib/types";
import { displayMeasurement } from "../lib/units";
import { useUnitSystem } from "./UnitControl";

function Trend({ series }: { series: TrendSeries }) {
  const units = useUnitSystem();
  const days = series.days.map((day) => ({ ...day,
    value: day.value === null ? null : displayMeasurement(day.value, series.unit, units).value,
  }));
  const unit = displayMeasurement(0, series.unit, units).unit;
  const values = days.flatMap((day) => day.value === null ? [] : [day.value]);
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const padding = (maximum - minimum) * 0.15 || 1;
  const low = minimum - padding;
  const high = maximum + padding;
  const x = (index: number) => 48 + index * 284 / Math.max(days.length - 1, 1);
  const y = (value: number) => 134 - (value - low) * 110 / (high - low);
  let path = "";
  let connected = false;
  days.forEach((day, index) => {
    if (day.value === null) { connected = false; return; }
    path += `${connected ? "L" : "M"}${x(index)},${y(day.value)} `;
    connected = true;
  });
  return (
    <article className="min-w-0 rounded-2xl bg-white p-4 ring-1 ring-tide/15">
      <h3 className="font-display text-lg font-semibold text-bay">{series.parameterName} ({unit})</h3>
      {values.length < 2 ? (
        <p className="my-5 text-sm text-ink/75">Insufficient data: fewer than two days have readings.</p>
      ) : (
        <figure className="mt-3">
          <svg viewBox="0 0 360 170" role="img" aria-label={`${series.parameterName}: daily averages in ${unit}. Missing days are gaps. Exact values are in the table.`}
            className="h-auto w-full text-tide">
            <path d="M48 24V134H332" fill="none" stroke="#a5bec5" />
            <text x="43" y={y(maximum) + 4} textAnchor="end" fontSize="11" fill="#14323b">{maximum.toFixed(1)}</text>
            <text x="43" y={y(minimum) + 4} textAnchor="end" fontSize="11" fill="#14323b">{minimum.toFixed(1)}</text>
            <path d={path} fill="none" stroke="currentColor" strokeWidth="2.5" />
            {days.map((day, index) => day.value === null ? null : (
              <circle key={day.date} cx={x(index)} cy={y(day.value)} r="4" fill="currentColor">
                <title>{`${formatCalendarDate(day.date)}: ${day.value.toFixed(1)} ${unit}`}</title>
              </circle>
            ))}
            <text x="48" y="157" fontSize="11" fill="#14323b">{days[0]?.date.slice(5)}</text>
            <text x="332" y="157" textAnchor="end" fontSize="11" fill="#14323b">{days.at(-1)?.date.slice(5)}</text>
          </svg>
          <figcaption className="text-sm text-ink/75">Pacific calendar days; gaps mean no readings.</figcaption>
        </figure>
      )}
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer font-bold text-tide">View daily averages table</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left">
            <caption className="sr-only">{series.parameterName} daily averages, {unit}, Pacific dates</caption>
            <thead><tr><th scope="col">Date</th><th scope="col">Average ({unit})</th><th scope="col">Readings</th></tr></thead>
            <tbody>{days.map((day) => (
              <tr key={day.date} className="border-t border-tide/15">
                <th scope="row" className="py-1.5 font-normal">{formatCalendarDate(day.date)}</th>
                <td>{day.value === null ? "Not available" : day.value.toFixed(1)}</td><td>{day.count}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </details>
      <a href={series.sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm font-bold text-tide underline">Source: USGS station page</a>
    </article>
  );
}

export function TrendCharts({ stationName, trends }: { stationName: string; trends: Trends }) {
  return (
    <section aria-labelledby="trends-heading">
      <h2 id="trends-heading" className="font-display text-2xl font-bold text-bay">Seven-day trends: {stationName}</h2>
      <p className="mt-1 text-sm text-ink/75">Daily averages for {formatDateWindow(trends.window)}. Each trend uses the same sensor as its latest measurement.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">{trends.series.map((series) => <Trend key={series.parameterCode} series={series} />)}</div>
    </section>
  );
}
