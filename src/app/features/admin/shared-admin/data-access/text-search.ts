/** Lowercase text without accents, to compare what the admin types with what is listed. */
export function normalizeText(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/** True when `query` is empty or appears in any of the `fields` (accent and case insensitive). */
export function matchesQuery(query: string, fields: readonly (string | undefined)[]): boolean {
  const needle = normalizeText(query);
  if (needle === '') return true;
  return fields.some((field) => normalizeText(field ?? '').includes(needle));
}
