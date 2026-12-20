/** The field a predicate entry names, a bare string being the field itself. */
export function fieldOf(entry: unknown) {
  return typeof entry === 'string'
    ? entry
    : typeof entry === 'object' &&
        entry !== null &&
        'field' in entry &&
        typeof entry.field === 'string'
      ? entry.field
      : ''
}
