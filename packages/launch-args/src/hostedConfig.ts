import { addRelativeUris } from '@jbrowse/add-track-core'

import { HOSTED_HINT, fetchJson } from './fetchJson.ts'
import { genomeConfigUrl } from './genome.ts'

import type { HostedConfig } from './hostedGenomes.ts'

/**
 * The config.json genomes.jbrowse.org hosts for a genome, its locations
 * stamped with its own URL as `baseUri`, so another page's session can carry
 * them.
 */
export async function fetchHostedConfig<C = HostedConfig>(genome: string) {
  const url = genomeConfigUrl(genome)
  const config = await fetchJson(url, `genome "${genome}"`, HOSTED_HINT)
  addRelativeUris(config as Record<string, unknown>, new URL(url))
  return config as C
}
