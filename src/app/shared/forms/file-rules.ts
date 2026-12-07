import { formatBytes } from '../utils/format-bytes';

const TYPE_LABELS: Record<string, string> = { 'video/mp4': 'MP4', 'video/webm': 'WebM' };

function listLabels(types: readonly string[]): string {
  const labels = types.map((type) => TYPE_LABELS[type] ?? type);
  return labels.length > 1
    ? `${labels.slice(0, -1).join(', ')} o ${labels.at(-1)}`
    : (labels[0] ?? '');
}

/** Splits an `accept` attribute value ('video/mp4,video/webm') into mime types. */
export function parseAccept(accept: string): string[] {
  return accept
    .split(',')
    .map((type) => type.trim())
    .filter((type) => type.length > 0);
}

/** Spanish error message for a file that breaks the type or size rule, or null when it is valid. */
export function validateFile(
  file: Pick<File, 'type' | 'size'>,
  allowedTypes: readonly string[],
  maxBytes: number,
): string | null {
  if (!allowedTypes.includes(file.type)) {
    return `Formato no permitido: el archivo debe ser ${listLabels(allowedTypes)}.`;
  }
  if (file.size > maxBytes) {
    return `El archivo debe pesar como máximo ${formatBytes(maxBytes)}.`;
  }
  return null;
}
