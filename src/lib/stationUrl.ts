export function stationUrl(stationId: string, query: string): string {
  const params = new URLSearchParams({ station: stationId });
  if (query) params.set("q", query);
  return `/?${params}`;
}
