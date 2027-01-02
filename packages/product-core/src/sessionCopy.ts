const COPY = ' (copy)'

/** A session opened beside the saved one it came from, named as its copy */
export function namedAsCopy<T extends Record<string, unknown>>(snap: T) {
  const { name } = snap
  return typeof name === 'string' && !name.endsWith(COPY)
    ? { ...snap, name: `${name}${COPY}` }
    : snap
}
