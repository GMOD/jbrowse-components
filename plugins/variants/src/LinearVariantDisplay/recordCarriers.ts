import { GENOTYPE_SPLITTER } from '../shared/constants.ts'
import {
  isNoCall,
  maskSpanningDeletion,
  spanningDeletionAllele,
} from '../shared/getPhasedColor.ts'

import type { CellDataResult } from '../VariantRPC/executeVariantCellData.ts'
import type { VariantFeatureInfo } from '../shared/types.ts'

/**
 * People, not haplotypes: a sample counts once, however many alts it carries.
 * Every shown sample is one of the three, so their sum is the denominator.
 */
export interface RecordCarriers {
  carriers: number
  nonCarriers: number
  noCall: number
}

// Once per interned genotype string: the ALT indices it calls (1 is ALT1),
// undefined for a no-call, so the per-sample walk parses nothing.
function genotypeAltIndices(dict: readonly string[], spanning: number) {
  return dict.map(call => {
    const genotype = maskSpanningDeletion(call, spanning)
    return isNoCall(genotype)
      ? undefined
      : genotype
          .split(GENOTYPE_SPLITTER)
          .filter(allele => allele !== '.' && allele !== '0')
          .map(Number)
  })
}

function countRecord(
  codes: Uint32Array,
  columns: readonly number[],
  altIndices: readonly (number[] | undefined)[],
  carriedAlleles: readonly boolean[],
): RecordCarriers {
  let carriers = 0
  let nonCarriers = 0
  let noCall = 0
  for (const column of columns) {
    const code = codes[column]!
    const called = code === 0 ? undefined : altIndices[code - 1]
    if (called === undefined) {
      noCall++
    } else if (called.some(alt => carriedAlleles[alt - 1])) {
      carriers++
    } else {
      nonCarriers++
    }
  }
  return { carriers, nonCarriers, noCall }
}

type CountedRecord = Pick<
  VariantFeatureInfo,
  'featureId' | 'genotypeCodes' | 'svType' | 'alt' | 'svAlleles'
>

/**
 * A record's carriers among `samples`, counted when first asked and once per
 * record: a walk of every sample, which only a drawn label or a hover reads.
 * A sample calling any ALT carries a small variant; an SV only one calling a
 * structural ALT, so a small allele beside it at an un-decomposed site does
 * not. `*`, an overlapping deletion's allele, is read as missing, as a sample
 * row paints it. One with no called allele is a no-call, which still counts
 * toward the samples.
 */
export function recordCarrierCounter(
  cellData: Pick<CellDataResult, 'sampleNames' | 'genotypeDict'>,
  samples: readonly string[],
) {
  let columns: number[] | undefined
  const altIndices = new Map<number, (number[] | undefined)[]>()
  const counted = new Map<string, RecordCarriers>()
  return (info: CountedRecord) => {
    if (!columns) {
      const columnOf = new Map(cellData.sampleNames.map((name, i) => [name, i]))
      columns = samples.flatMap(name => {
        const column = columnOf.get(name)
        return column === undefined ? [] : [column]
      })
    }
    let carriers = counted.get(info.featureId)
    if (!carriers) {
      const spanning = spanningDeletionAllele(info.alt)
      const called =
        altIndices.get(spanning) ??
        genotypeAltIndices(cellData.genotypeDict, spanning)
      altIndices.set(spanning, called)
      carriers = countRecord(
        info.genotypeCodes,
        columns,
        called,
        info.alt.map(
          (_, i) => info.svType === '' || info.svAlleles[i] === true,
        ),
      )
      counted.set(info.featureId, carriers)
    }
    return carriers
  }
}

export type RecordCarrierCounter = ReturnType<typeof recordCarrierCounter>

function sampleCount({ carriers, nonCarriers, noCall }: RecordCarriers) {
  return carriers + nonCarriers + noCall
}

/**
 * "17%" of every shown sample; "<1%" for a carrier that rounds to none, and
 * ">99%" short of every sample where it rounds to all. Empty while no shown
 * sample has a call, which says nothing of who carries.
 */
export function carrierPercent(c: RecordCarriers) {
  const samples = sampleCount(c)
  const percent = Math.round((100 * c.carriers) / samples)
  return c.carriers + c.nonCarriers === 0
    ? ''
    : c.carriers > 0 && percent === 0
      ? '<1%'
      : c.carriers < samples && percent === 100
        ? '>99%'
        : `${percent}%`
}

/** "538 of 3,202 samples (17%); 1 non-carrier, 2,663 no-call" */
export function carrierSummary(c: RecordCarriers) {
  const count = (n: number) => n.toLocaleString('en-US')
  const nonCarriers = `${count(c.nonCarriers)} non-carrier${c.nonCarriers === 1 ? '' : 's'}`
  const noCall = c.noCall > 0 ? `, ${count(c.noCall)} no-call` : ''
  const percent = carrierPercent(c)
  const share = percent ? ` (${percent})` : ''
  return `${count(c.carriers)} of ${count(sampleCount(c))} samples${share}; ${nonCarriers}${noCall}`
}
