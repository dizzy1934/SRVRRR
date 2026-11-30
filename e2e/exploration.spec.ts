import { test, expect } from "@playwright/test";

const stations = [
  ["USGS-11162765", "SF Bay at the San Mateo Bridge"],
  ["USGS-374811122235001", "SF Bay at Pier 17, San Francisco"],
  ["USGS-374938122251801", "SF Bay at Alcatraz Island (northeast shore)"],
  ["USGS-373015122071000", "South SF Bay at the Dumbarton Bridge"],
];

test.beforeEach(async ({ page }) => {
  await page.route("https://tile.openstreetmap.org/**", (route) => route.fulfill({ status: 204 }));
});

test("rapid selection keeps the current station while earlier requests finish", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const a = page.locator(`a[href*="station=${stations[0][0]}"]`);
  await a.click();
  await expect(a).toHaveAttribute("aria-current", "true");
  const b = page.locator(`a[href*="station=${stations[1][0]}"]`);
  await b.click();
  await expect(page.getByRole("heading", { name: `Latest measurements: ${stations[1][1]}`, exact: true })).toBeVisible();
  await expect(page.getByText("Fixture Heron", { exact: true })).toBeVisible();
  await expect(page.getByText("The lookup failed.", { exact: false }).first()).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole("heading", { name: `Latest measurements: ${stations[0][1]}`, exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: `Wildlife seen near ${stations[1][1]}`, exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: `Seven-day trends: ${stations[1][1]}`, exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: `Wildlife seen near ${stations[0][1]}`, exact: true })).toHaveCount(0);
  await expect(b).toHaveAttribute("aria-current", "true");
});

test("all four direct links stream data despite stalled ranks and history", async ({ page }, testInfo) => {
  for (const [id, name] of stations) {
    const started = Date.now();
    await page.goto(`/?station=${id}&q=Bay`, { waitUntil: "commit" });
    await expect(page.getByRole("heading", { name: `Latest measurements: ${name}`, exact: true })).toBeVisible();
    await expect(page.getByText("Fixture Heron", { exact: true })).toBeVisible();
    expect(Date.now() - started).toBeLessThan(3000);
    await expect(page.getByRole("link", { name: `${name} Viewing`, exact: true })).toHaveAttribute("aria-current", "true");
    await expect(page.getByText("Last recorded", { exact: true })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);
    await page.screenshot({ path: testInfo.outputPath(`${id}.png`), fullPage: true });
  }
});

test("map and list keep search and zoom; warm selection responds within a second", async ({ page }) => {
  await page.goto(`/?station=${stations[1][0]}&q=Bay`, { waitUntil: "domcontentloaded" });
  const map = page.getByRole("application", { name: /Station map/ });
  await expect(map.locator(".leaflet-interactive")).toHaveCount(4);
  const original = await map.elementHandle();
  const initialZoom = await map.locator(".leaflet-proxy").getAttribute("style");
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(map.locator(".leaflet-proxy")).not.toHaveAttribute("style", initialZoom!);
  await expect(map.locator(".leaflet-map-pane")).not.toHaveClass(/leaflet-zoom-anim/);
  const zoom = await map.locator(".leaflet-proxy").getAttribute("style");
  const started = Date.now();
  await page.getByRole("link", { name: stations[2][1], exact: true }).click();
  await expect(page.getByRole("heading", { name: `Latest measurements: ${stations[2][1]}`, exact: true })).toBeVisible();
  expect(Date.now() - started).toBeLessThan(1000);
  expect(await original!.evaluate((element) => element.isConnected)).toBe(true);
  await expect(map.locator(".leaflet-proxy")).toHaveAttribute("style", zoom!);
  // A marker and a list link both enter the shared selection handler.
  await page.getByRole("button", { name: "Zoom out" }).click();
  await expect(map.locator(".leaflet-proxy")).not.toHaveAttribute("style", zoom!);
  await expect(map.locator(".leaflet-map-pane")).not.toHaveClass(/leaflet-zoom-anim/);
  const markerZoom = await map.locator(".leaflet-proxy").getAttribute("style");
  await map.locator(".leaflet-interactive").nth(1).click();
  await expect(page).toHaveURL(new RegExp(`station=${stations[1][0]}&q=Bay`));
  await expect(map.locator(".leaflet-proxy")).toHaveAttribute("style", markerZoom!);
});

test("keyboard units persist, update charts and radius, and cause no navigation", async ({ page }) => {
  await page.goto(`/?station=${stations[1][0]}`, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: /Seven-day trends:/ })).toBeVisible();
  const requests: string[] = [];
  page.on("request", (request) => { if (request.isNavigationRequest() || request.url().includes("_rsc=")) requests.push(request.url()); });
  const metric = page.getByRole("radio", { name: "Metric", exact: true });
  await metric.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "US customary" })).toBeChecked();
  await expect(page.getByText("°F", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Water temperature (°F)", exact: true })).toBeVisible();
  await expect(page.getByText("about 3.1 mi", { exact: true })).toBeVisible();
  expect(requests).toHaveLength(0);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByRole("radio", { name: "US customary" })).toBeChecked();
  await expect(page.getByText("°F", { exact: true })).toBeVisible();
  const target = page.getByRole("link", { name: stations[2][1], exact: true });
  await target.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: `Latest measurements: ${stations[2][1]}`, exact: true })).toBeVisible();
  await page.getByText("View daily averages table", { exact: true }).first().click();
  await expect(page.getByRole("table").first()).toBeVisible();
  await expect(page.getByRole("table").first().getByRole("row")).toHaveCount(8);
});
