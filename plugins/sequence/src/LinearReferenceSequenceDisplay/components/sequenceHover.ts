import { complement } from '@jbrowse/core/util'

import {
  baseRowComplemented,
  codonPhase,
  readCodon,
} from './sequenceGeometry.ts'

import type { Codon, SequenceRow } from './sequenceGeometry.ts'
import type { Frame } from '@jbrowse/core/util'

export type HoverDetail =
  // `strand` is the strand the reported `base` belongs to, which is not always
  // the strand of the row it was read from — see hoverDetailForRow.
  | { type: 'base'; strand: 1 | -1; base: string }
  | { type: 'residue'; residue: string }
  | ({ type: 'codon'; frame: Frame } & Codon)

export interface SequenceHover {
  refName: string
  // 1-based genomic position for display
  coord: number
  // absent when the cursor is between rows (e.g. off the bottom of the stack)
  detail?: HoverDetail
}

/**
 * What the display painted at genomic `coord0` in a given row. `reversed` is the
 * block's display orientation; a base reports the strand its letter belongs to,
 * which on a flipped block is not the row's own.
 */
export function hoverDetailForRow(
  row: SequenceRow,
  seq: string,
  seqStart: number,
  coord0: number,
  reversed: boolean,
  isDna: boolean,
  codonTable: Record<string, string>,
): HoverDetail | undefined {
  if (row.type === 'base') {
    const letter = seq[coord0 - seqStart]
    if (!letter) {
      return undefined
    }
    if (!isDna) {
      return { type: 'residue', residue: letter }
    }
    const complemented = baseRowComplemented(row.strand, reversed, isDna)
    return {
      type: 'base',
      strand: complemented ? -1 : 1,
      base: complemented ? complement(letter) : letter,
    }
  }
  const i = coord0 - codonPhase(coord0, row.frame) - seqStart
  return i >= 0 && i + 3 <= seq.length
    ? {
        type: 'codon',
        frame: row.frame,
        ...readCodon(seq, i, row.frame, codonTable),
      }
    : undefined
}
