import { spanningDeletionAllele } from '../shared/getPhasedColor.ts'
import { resolveSampleName } from '../shared/getSources.ts'
import { hasProcessGenotypes } from '../shared/hasProcessGenotypes.ts'
import { MISSING, readAltDosages } from './genotypeMatrixEncoding.ts'

import type { Source } from '../shared/types.ts'
import type { MatrixWalk } from './matrixWalk.ts'
import type { Feature } from '@jbrowse/core/util'

/**
 * The ALT number of each column a record takes in the dosage matrix: every one
 * but the spanning deletion's, and one column even for a record left with
 * none, since the genotypes are still readable and an all-ref column is a real
 * observation.
 */
export function altColumns(feature: Feature) {
  const alt = (feature.get('ALT') as string[] | undefined) ?? []
  const spanning = spanningDeletionAllele(alt)
  const alleles = alt.map((_, i) => i + 1).filter(n => n !== spanning)
  return alleles.length > 0 ? alleles : [1]
}

/** A row per source of `walk`'s features' ALT dosages (`readAltDosages`). */
export async function dosageMatrixOf(
  {
    features,
    sampleIdxByKey,
    samplesLen,
    headerRemapOf,
    breakpoint,
    report,
  }: MatrixWalk,
  sources: Source[],
) {
  // resolved once per source, not per (source, feature)
  const resolved = sources.map(s => ({
    name: s.name,
    key: resolveSampleName(s),
  }))

  // A site contributes a column per ALT allele (`altColumns`), so a
  // pre-pass sums the offsets and each row stays one pre-sized Float32Array.
  // Float32 because a no-call is NaN (genotypeMatrixEncoding.ts).
  const numFeatures = features.length
  const altCounts = new Int32Array(numFeatures)
  const colOffsets = new Int32Array(numFeatures)
  let numCols = 0
  let maxAlts = 1
  for (let f = 0; f < numFeatures; f++) {
    const k = altColumns(features[f]!).length
    altCounts[f] = k
    colOffsets[f] = numCols
    numCols += k
    if (k > maxAlts) {
      maxAlts = k
    }
  }
  // A Map keyed in `resolved` order, which the cluster `order` indexes; a plain
  // object would renumber numeric sample IDs (see ClusterMatrix).
  const rows = new Map<string, Float32Array>()
  const rowArrays: Float32Array[] = []
  for (const r of resolved) {
    const arr = new Float32Array(numCols)
    rows.set(r.name, arr)
    rowArrays.push(arr)
  }

  // Per feature, processGenotypes fills a reusable dosage buffer indexed by
  // canonical sample column, with no Record and no substring; a feature
  // without it falls back to its genotypes Record.
  const used = new Uint8Array(samplesLen)
  // one slot per (sample, ALT) for the widest site, reused across every site
  const dosages = new Float32Array(samplesLen * maxAlts)
  const resolvedSampleIdx = resolved.map(r => {
    const idx = sampleIdxByKey.get(r.key) ?? -1
    if (idx !== -1) {
      used[idx] = 1
    }
    return idx
  })

  for (let f = 0; f < numFeatures; f++) {
    const feature = features[f]!
    const numAlts = altCounts[f]!
    const col = colOffsets[f]!
    const spanning = spanningDeletionAllele(feature.get('ALT'))
    if (hasProcessGenotypes(feature) && samplesLen > 0) {
      // a column this record's header lacks gets no callback, nor does any
      // column of a record whose FORMAT has no GT, and either would keep the
      // previous feature's dosage
      dosages.fill(MISSING, 0, samplesLen * numAlts)
      const remap = headerRemapOf(feature)
      feature.processGenotypes((str, start, end, sampleIdx) => {
        const column = remap === undefined ? sampleIdx : remap[sampleIdx]!
        if (column >= 0 && column < samplesLen && used[column]) {
          readAltDosages(
            str,
            start,
            end,
            dosages,
            column * numAlts,
            numAlts,
            spanning,
          )
        }
      })
      for (let k = 0; k < rowArrays.length; k++) {
        const idx = resolvedSampleIdx[k]!
        const row = rowArrays[k]!
        if (idx === -1) {
          for (let j = 0; j < numAlts; j++) {
            row[col + j] = MISSING
          }
        } else {
          const from = idx * numAlts
          for (let j = 0; j < numAlts; j++) {
            row[col + j] = dosages[from + j]!
          }
        }
      }
    } else {
      // a sites-only record has no `genotypes` field, and `readAltDosages`
      // reads '' as missing
      const genotypes =
        (feature.get('genotypes') as Record<string, string> | undefined) ?? {}
      for (let k = 0; k < resolved.length; k++) {
        const gt = genotypes[resolved[k]!.key] ?? ''
        readAltDosages(gt, 0, gt.length, rowArrays[k]!, col, numAlts, spanning)
      }
    }
    report(f)
    if (breakpoint.due()) {
      await breakpoint.yield()
    }
  }
  return rows
}
