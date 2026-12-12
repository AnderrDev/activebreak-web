/** Human-readable size in Spanish style: 52428800 → '50 MB', 1536 → '1,5 KB'. */
export function formatBytes(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const rounded = Number.isInteger(value) ? String(value) : value.toFixed(1).replace('.', ',');
  return `${rounded} ${units[unit]}`;
}
