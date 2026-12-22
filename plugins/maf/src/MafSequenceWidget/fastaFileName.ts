import { assembleLocStringRaw } from '@jbrowse/core/util'

import type { Region } from '@jbrowse/core/util'

/**
 * What the FASTA download saves itself as. Every download used to be
 * `sequence.fasta`, so a second locus overwrote the first in the browser's
 * download folder — or landed beside it as `sequence (1).fasta`, which names
 * neither locus.
 *
 * The coordinates are `assembleLocStringRaw`'s, the 1-based pair the rest of
 * the app shows, with `:` and `..` swapped for characters every filesystem
 * accepts. Falls back to the old name when the widget has no region.
 */
export function fastaFileName(regions: readonly Region[] = []) {
  const [first] = regions
  const more = regions.length > 1 ? `_and_${regions.length - 1}_more` : ''
  return first
    ? `${assembleLocStringRaw(first).replace(':', '_').replace('..', '-')}${more}.fasta`
    : 'sequence.fasta'
}
