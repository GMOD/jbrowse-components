import { spanningDeletionAllele } from '../shared/getPhasedColor.ts'
import { expandSourcesToHaplotypes } from '../shared/getSources.ts'
import { hasProcessGenotypes } from '../shared/hasProcessGenotypes.ts'
import {
  MISSING,
  readPhasedAlleleIndicators,
} from './genotypeMatrixEncoding.ts'

import type { Source } from '../shared/types.ts'
import type { MatrixWalk } from './matrixWalk.ts'

/**
 * A row per haplotype of `sources` of whether it carries an ALT at each of
 * `walk`'s features (`readPhasedAlleleIndicators`).
 */
export async function phasedMatrixOf(
  {
    features,
    sampleIdxByKey,
    samplesLen,
    headerRemapOf,
    breakpoint,
    report,
  }: MatrixWalk,
  sources: Source[],
  samplePloidy: Record<string, number>,
) {
  // One entry per output row, through the `expandSourcesToHaplotypes` the cell
  // computation and the model's `sources` use, so the returned `order` lines up
  // with the caller's rows. A source already naming one haplotype contributes
  // that row alone.
  const rowSpecs = expandSourcesToHaplotypes({ sources, samplePloidy })

  // Float32 because a haplotype with nothing to say is NaN
  // (genotypeMatrixEncoding.ts)
  //
  // One column per record, so a site split one record per ALT keeps its
  // alleles apart. Merging a split site into one column was tried and reverted
  // (2026-10-14): of the HPRC callset's 140,926 split sites, 18,506 mix
  // insertions and deletions the merged column could no longer tell apart.
  // Collapsing alleles that are one event belongs in the data build.
  const numFeatures = features.length
  // Map, keyed in `rowSpecs` order — see dosageMatrixOf.
  const rows = new Map<string, Float32Array>()
  const rowArrays = rowSpecs.map(spec => {
    const arr = new Float32Array(numFeatures)
    rows.set(spec.name, arr)
    return arr
  })

  // wide enough for every haplotype some row asks for, which for a pre-expanded
  // source is its own HP
  let maxPloidy = 1
  for (const spec of rowSpecs) {
    if (spec.HP + 1 > maxPloidy) {
      maxPloidy = spec.HP + 1
    }
  }
  const used = new Uint8Array(samplesLen)
  const rowSampleIdx = Int32Array.from(rowSpecs, spec => {
    const idx = sampleIdxByKey.get(spec.sampleName) ?? -1
    if (idx !== -1) {
      used[idx] = 1
    }
    return idx
  })
  const rowHp = Int32Array.from(rowSpecs, spec => spec.HP)
  // per-sample haplotype indicators for the feature being read, one flat buffer
  // laid out [sample0 hp0..hpN, sample1 hp0..hpN, ...]
  const indicators = new Float32Array(samplesLen * maxPloidy)
  const scratch = new Float32Array(maxPloidy)

  for (let f = 0; f < numFeatures; f++) {
    const feature = features[f]!
    const spanning = spanningDeletionAllele(feature.get('ALT'))
    if (hasProcessGenotypes(feature) && samplesLen > 0) {
      // a column this record's header lacks gets no callback, nor does any
      // column of a record whose FORMAT has no GT
      indicators.fill(MISSING)
      const remap = headerRemapOf(feature)
      feature.processGenotypes((str, start, end, sampleIdx) => {
        const column = remap === undefined ? sampleIdx : remap[sampleIdx]!
        if (column >= 0 && column < samplesLen && used[column]) {
          readPhasedAlleleIndicators(
            str,
            start,
            end,
            indicators,
            column * maxPloidy,
            maxPloidy,
            spanning,
          )
        }
      })
      for (let k = 0; k < rowArrays.length; k++) {
        const idx = rowSampleIdx[k]!
        rowArrays[k]![f] =
          idx === -1 ? MISSING : indicators[idx * maxPloidy + rowHp[k]!]!
      }
    } else {
      // `?? {}` for the sites-only case — see dosageMatrixOf.
      const genotypes =
        (feature.get('genotypes') as Record<string, string> | undefined) ?? {}
      // a sample's genotype is scanned once for each run of its adjacent rows
      let scannedKey: string | undefined
      for (let k = 0; k < rowArrays.length; k++) {
        const { sampleName: key, HP: hp } = rowSpecs[k]!
        if (key !== scannedKey) {
          const val = genotypes[key]
          readPhasedAlleleIndicators(
            val ?? '',
            0,
            val?.length ?? 0,
            scratch,
            0,
            maxPloidy,
            spanning,
          )
          scannedKey = key
        }
        rowArrays[k]![f] = scratch[hp]!
      }
    }
    report(f)
    if (breakpoint.due()) {
      await breakpoint.yield()
    }
  }
  return rows
}
