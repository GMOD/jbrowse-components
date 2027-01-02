const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

// the keys whose value may be a file written as a bare string, which has no
// object to carry a baseUri until it becomes `{ uri }`
// `textSearchAdapter` is the betas' spelling of `textSearch.adapter`
const FILE_KEYS = new Set([
  'textSearchAdapter',
  'refNameAliases',
  'cytobands',
  'bedLocation',
  'htsgetBase',
])
const FILE_LIST_KEYS = new Set(['aggregateTextSearchAdapters'])

// an adapter's other files written as bare strings, whose shorthand takes the
// `baseUri` beside them. `rows.tree` holds newick, hence the adapter
const ADAPTER_FILE_KEYS = new Set(['bed1', 'bed2', 'tree'])

function isAdapterFile(
  config: Record<string, unknown>,
  key: string,
  value: unknown,
) {
  return (
    ADAPTER_FILE_KEYS.has(key) &&
    typeof value === 'string' &&
    typeof config.type === 'string' &&
    config.type.endsWith('Adapter')
  )
}

/** Whether `key` holds a file, or a list of them, that may be written short. */
export function isShortFileKey(key: string) {
  return FILE_KEYS.has(key) || FILE_LIST_KEYS.has(key)
}

/** `value` with each file `key` may hold as a bare string made `{ uri }`. */
export function liftBareFiles(key: string, value: unknown) {
  const lift = (file: unknown) =>
    typeof file === 'string' ? { uri: file } : file
  return FILE_KEYS.has(key)
    ? lift(value)
    : key === 'textSearch' &&
        isObject(value) &&
        typeof value.adapter === 'string'
      ? { ...value, adapter: lift(value.adapter) }
      : FILE_LIST_KEYS.has(key) &&
          Array.isArray(value) &&
          value.some(file => typeof file === 'string')
        ? value.map(lift)
        : value
}

/**
 * Stamp `baseUri` next to every `uri` in a config, and beside the bare URI
 * strings of a MultiWiggle's `bigWigs`, an MCScan adapter's `bed1` and `bed2`
 * and a MAF adapter's `tree`, so relative URIs resolve against the location the
 * config itself was loaded from. A file written as a bare string where a
 * location object can go (a search index, `refNameAliases`, `cytobands`, a
 * `genomeColumns` entry's `bedLocation`, `htsgetBase`) has no object to stamp,
 * so it becomes `{ uri, baseUri }`.
 * jbrowse-web runs this when it fetches a config.json from a URL; anything that
 * injects a fetched config as an object (a hub, a track hub connection, a
 * headless render) has to run it too, or the config's relative data URIs
 * resolve against the page.
 */
export function addRelativeUris(
  config: Record<string, unknown> | null,
  base: URL,
) {
  if (isObject(config)) {
    for (const key of Object.keys(config)) {
      const value = liftBareFiles(key, config[key])
      if (value !== config[key]) {
        config[key] = value
      }
      if (isObject(value)) {
        addRelativeUris(value, base)
      }
      if (
        key === 'uri' ||
        (key === 'bigWigs' && Array.isArray(value)) ||
        isAdapterFile(config, key, value)
      ) {
        // `||`, since a location with an empty base resolves as one with none
        config.baseUri ||= base.href
      }
    }
  }
}
