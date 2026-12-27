import { addRelativeUris } from '@jbrowse/add-track-core'

export { addRelativeUris } from '@jbrowse/add-track-core'

/**
 * A copy of `config` with every relative URI stamped against the page, which
 * is what the page itself would resolve it against. An RPC worker started from
 * a `blob:` URL has no such base, so a location it receives without one fails
 * to parse there.
 */
export function withPageBaseUri<T>(config: T): T {
  if (typeof document === 'undefined' || config === undefined) {
    return config
  }
  const copy = structuredClone(config)
  addRelativeUris(copy as Record<string, unknown>, new URL(document.baseURI))
  return copy
}

// a location node is `{ uri }` plus at most these; anything else carrying a
// `uri` is a shorthand (`{ type, uri }`, a TwoBit's `{ uri, chromSizes }`)
// whose other bare files also resolve against its `baseUri`
const LOCATION_KEYS = new Set([
  'uri',
  'baseUri',
  'locationType',
  'internetAccountId',
  'internetAccountPreAuthorization',
])

/**
 * A copy of `config` that reads the same anywhere it is pasted, without the
 * `baseUri` noise: each location node's `uri` resolved against its `baseUri`,
 * which is dropped. A shorthand keeps its `baseUri`, which its other files
 * still need.
 */
export function withAbsoluteLocations<T>(config: T): T {
  if (Array.isArray(config)) {
    return config.map(item => withAbsoluteLocations(item) as unknown) as T
  }
  if (typeof config === 'object' && config !== null) {
    const { uri, baseUri, ...rest } = config as Record<string, unknown>
    const isLocation =
      typeof uri === 'string' &&
      typeof baseUri === 'string' &&
      URL.canParse(uri, baseUri) &&
      Object.keys(rest).every(key => LOCATION_KEYS.has(key))
    return Object.fromEntries(
      isLocation
        ? [['uri', new URL(uri, baseUri).href], ...Object.entries(rest)]
        : Object.entries(config).map(([key, value]) => [
            key,
            withAbsoluteLocations(value),
          ]),
    ) as T
  }
  return config
}

/**
 * Inverse of {@link addRelativeUris}: recursively delete `baseUri` keys
 * (mutates in place). Given the `base` addRelativeUris stamped, only the keys
 * equal to it go, so a `baseUri` the config's author wrote survives the admin
 * "Save config" round trip.
 */
export function stripBaseUris<T>(config: T, base?: string): T {
  if (typeof config === 'object' && config !== null) {
    for (const key of Object.keys(config)) {
      const obj = config as Record<string, unknown>
      if (key === 'baseUri') {
        if (base === undefined || obj[key] === base) {
          delete obj[key]
        }
      } else {
        stripBaseUris(obj[key], base)
      }
    }
  }
  return config
}
