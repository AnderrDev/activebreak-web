/** `:id` of the route as a positive integer, or null (the screen then shows «not found»). */
export function parseRouteId(value: string | undefined): number | null {
  if (value === undefined || !/^\d+$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
