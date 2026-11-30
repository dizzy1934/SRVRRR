import type { DateWindow } from "./types";

export const PACIFIC = "America/Los_Angeles";

export function pacificDateKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: PACIFIC, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(date);
}

export function shiftDateKey(key: string, days: number): string {
  const date = new Date(`${key}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function pacificMidnight(key: string): Date {
  const target = Date.parse(`${key}T00:00:00Z`);
  let instant = target;
  // Resolve the offset at the target instant, including DST transition days.
  for (let i = 0; i < 3; i++) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: PACIFIC, timeZoneName: "longOffset",
    }).formatToParts(new Date(instant));
    const offset = parts.find((part) => part.type === "timeZoneName")!.value;
    const match = /GMT([+-])(\d{2}):(\d{2})/.exec(offset);
    const minutes = match ? (Number(match[2]) * 60 + Number(match[3])) * (match[1] === "+" ? 1 : -1) : 0;
    instant = target - minutes * 60_000;
  }
  return new Date(instant);
}

function windowBetween(startDate: string, endDate: string): DateWindow {
  return {
    startDate, endDate,
    startAt: pacificMidnight(startDate).toISOString(),
    endAt: pacificMidnight(shiftDateKey(endDate, 1)).toISOString(),
  };
}

export function trendWindow(now = new Date()): DateWindow {
  const today = pacificDateKey(now);
  return windowBetween(shiftDateKey(today, -7), shiftDateKey(today, -1));
}

export function sightingsWindow(now = new Date()): DateWindow {
  const today = pacificDateKey(now);
  return windowBetween(shiftDateKey(today, -29), today);
}

export function windowKey(window: DateWindow): string {
  return `${window.startDate}/${window.endDate}`;
}

export function windowDates(window: DateWindow): string[] {
  const dates: string[] = [];
  for (let day = window.startDate; day <= window.endDate; day = shiftDateKey(day, 1)) dates.push(day);
  return dates;
}

export function formatCalendarDate(key: string): string {
  return new Date(`${key}T12:00:00Z`).toLocaleDateString("en-US", {
    timeZone: PACIFIC, month: "short", day: "numeric", year: "numeric",
  });
}

export function formatDateWindow(window: DateWindow): string {
  return `${formatCalendarDate(window.startDate)} – ${formatCalendarDate(window.endDate)} (Pacific)`;
}
