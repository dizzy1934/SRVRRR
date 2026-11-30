/** @jest-environment jsdom */

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MeasurementCards } from "./MeasurementCards";
import { RadiusLabel, UnitControl } from "./UnitControl";
import { UNIT_STORAGE_KEY } from "../lib/units";

const now = new Date("2026-11-30T01:00:00Z");
const reading = {
  stationId: "A", parameterCode: "00010", parameterName: "Water temperature", value: 18.1, unit: "°C",
  collectedAt: now, sourceUrl: "https://example.test/A",
};

afterEach(() => {
  cleanup(); jest.restoreAllMocks(); localStorage.clear();
  act(() => { window.dispatchEvent(new StorageEvent("storage")); });
});

function App() {
  return <><UnitControl /><RadiusLabel /><MeasurementCards stationName="Bay" measurements={[reading]} now={now} /></>;
}

it("updates cards and radius immediately and remembers the choice across mounts", () => {
  const view = render(<App />);
  expect((screen.getByRole("radio", { name: "Metric" }) as HTMLInputElement).checked).toBe(true);
  expect(screen.getByText("°C")).toBeTruthy();
  fireEvent.click(screen.getByRole("radio", { name: "US customary" }));
  expect(screen.getByText("64.6")).toBeTruthy();
  expect(screen.getByText("°F")).toBeTruthy();
  expect(screen.getByText("about 3.1 mi")).toBeTruthy();
  expect(localStorage.getItem(UNIT_STORAGE_KEY)).toBe("us");
  view.unmount();
  render(<App />);
  expect((screen.getByRole("radio", { name: "US customary" }) as HTMLInputElement).checked).toBe(true);
});

it("still changes units when browser storage is blocked", () => {
  jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
  render(<App />);
  fireEvent.click(screen.getByRole("radio", { name: "US customary" }));
  expect(screen.getByText("°F")).toBeTruthy();
});
