let counter = 0;

/** Returns a document-unique id such as `ab-field-3` for `for`/`aria-describedby` links. */
export function uniqueId(prefix: string): string {
  counter += 1;
  return `${prefix}-${counter}`;
}
