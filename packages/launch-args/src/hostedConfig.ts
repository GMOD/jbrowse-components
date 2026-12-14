import { HOSTED_HINT, fetchJson } from './fetchJson.ts'
import { genomeConfigUrl } from './genome.ts'

import type { HostedConfig } from './hostedGenomes.ts'

// `textSearchAdapter` is the betas' spelling of `textSearch.adapter`
const FILE_KEYS = new Set([
  'textSearchAdapter',
  'refNameAliases',
  'cytobands',
  'bedLocation',
])
const FILE_LIST_KEYS = new Set(['aggregateTextSearchAdapters'])

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

function liftBareFiles(key: string, value: unknown) {
  const lift = (file: unknown) =>
    typeof file === 'string' ? { uri: file } : file
  return FILE_KEYS.has(key)
    ? lift(value)
    : key === 'textSearch' &&
        isRecord(value) &&
        typeof value.adapter === 'string'
      ? { ...value, adapter: lift(value.adapter) }
      : FILE_LIST_KEYS.has(key) &&
          Array.isArray(value) &&
          value.some(file => typeof file === 'string')
        ? value.map(lift)
        : value
}

/**
 * Stamp `baseUri` beside every `uri` in a config, so its relative locations
 * resolve against the config rather than the page that opens it, turning a
 * file written as a bare string into `{ uri }` first. A copy of
 * `addRelativeUris` in `@jbrowse/core/util/addRelativeUris`, so this package
 * needs no core; `hostedConfig.test.ts` holds the two together.
 */
export function addRelativeUris(config: unknown, base: URL) {
  if (isRecord(config)) {
    for (const key of Object.keys(config)) {
      const value = liftBareFiles(key, config[key])
      if (value !== config[key]) {
        config[key] = value
      }
      addRelativeUris(value, base)
      if (key === 'uri' || (key === 'bigWigs' && Array.isArray(value))) {
        config.baseUri ??= base.href
      }
    }
  }
}

/**
 * The config.json genomes.jbrowse.org hosts for a genome, its locations
 * stamped with its own URL as `baseUri`, so another page's session can carry
 * them.
 */
export async function fetchHostedConfig<C = HostedConfig>(genome: string) {
  const url = genomeConfigUrl(genome)
  const config = await fetchJson(url, `genome "${genome}"`, HOSTED_HINT)
  addRelativeUris(config, new URL(url))
  return config as C
}
