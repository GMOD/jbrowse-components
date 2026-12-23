import { IUPAC_BASES, complementTable } from '@jbrowse/core/util'
import { getGeneticCode } from '@jbrowse/core/util/geneticCodes'

import {
  baseRowComplemented,
  frameShiftBounds,
  readCodon,
  rowLayout,
} from './sequenceGeometry.ts'

import type { SequenceRegionData } from '../model.ts'
import type {
  CellEncoding,
  ColorPalette,
  SeqColor,
} from './sequenceGeometry.ts'
import type { Frame } from '@jbrowse/core/util'

/**
 * One row's worth of cells per base or codon, as the `sequenceCell` shape
 * reads them: `[x, x2)` in absolute bp, the stack slot, the packed fill, and
 * whether the cell takes a border and a letter once zoomed in. A partial codon
 * at a region edge is a cell with no border.
 */
export interface SequenceCellChannels {
  x: Uint32Array
  x2: Uint32Array
  row: Uint32Array
  color: Uint32Array
  bordered: Uint32Array
  count: number
}

export interface SequenceCells {
  bases: SequenceCellChannels
  codons: SequenceCellChannels
}

/**
 * The letter and color of the base at `fwd` in a base row. A peptide track's
 * residues are not nucleotides (its A/C/G/T are Ala, Cys, Gly and Thr), so only
 * DNA consults the base palette.
 */
export function baseCell(
  fwd: string,
  complemented: boolean,
  isDna: boolean,
  palette: ColorPalette,
) {
  const letter = complemented ? (complementTable[fwd] ?? fwd) : fwd
  const color =
    (isDna ? palette.bases.get(letter.toUpperCase()) : undefined) ??
    palette.fallback
  return { letter, color }
}

/** The amino acid and color of the codon starting at `i`. */
export function codonCell(
  seq: string,
  i: number,
  frame: Frame,
  codonTable: Record<string, string>,
  palette: ColorPalette,
) {
  const { aminoAcid, kind } = readCodon(seq, i, frame, codonTable)
  const color: SeqColor =
    kind === 'start'
      ? palette.start
      : kind === 'stop'
        ? palette.stop
        : frameColor(frame, palette)
  return { aminoAcid, color }
}

export function frameColor(frame: Frame, palette: ColorPalette) {
  return palette.frames.get(frame) ?? palette.fallback
}

const ASCII_CODES = 128
const ASCII_MASK = ASCII_CODES - 1

/** The packed fill of every character a base row can hold, by char code. */
function baseColors(
  complemented: boolean,
  isDna: boolean,
  palette: ColorPalette,
) {
  return Uint32Array.from(
    { length: ASCII_CODES },
    (_, code) =>
      baseCell(String.fromCharCode(code), complemented, isDna, palette).color
        .abgr,
  )
}

// The letters a codon is read from: the four bases and the IUPAC codes, which
// a genetic code reads where every base they stand for gives one residue (`CTN`
// is a leucine). Anything else — a gap, an unplaced base — is the last letter,
// which no codon table has an entry for, so its codon reads as X.
const CODON_LETTERS = [...Object.keys(IUPAC_BASES), '-']
const OTHER = CODON_LETTERS.length - 1
const LETTER_INDEX = Uint8Array.from({ length: ASCII_CODES }, (_, code) => {
  const i = CODON_LETTERS.indexOf(String.fromCharCode(code).toUpperCase())
  return i === -1 ? OTHER : i
})

function codonIndex(a: number, b: number, c: number) {
  return (a * CODON_LETTERS.length + b) * CODON_LETTERS.length + c
}

const NORMAL = 0
const START = 1
const STOP = 2

/**
 * Every codon's kind, by `codonIndex`, read forward and read reversed — which
 * is all a cell's fill turns on, since the palette supplies the three colors.
 * One table per genetic code rather than one per row: the codon table a
 * `geneticCodeId` gives is memoized and immutable, so the kinds it implies are
 * worth keeping beside it.
 */
const kindCache = new WeakMap<Record<string, string>, Uint8Array[]>()

function codonKinds(codonTable: Record<string, string>) {
  let kinds = kindCache.get(codonTable)
  if (!kinds) {
    const size = CODON_LETTERS.length ** 3
    kinds = [new Uint8Array(size), new Uint8Array(size)]
    for (const [a, x] of CODON_LETTERS.entries()) {
      for (const [b, y] of CODON_LETTERS.entries()) {
        for (const [c, z] of CODON_LETTERS.entries()) {
          const i = codonIndex(a, b, c)
          for (const [r, reversed] of kinds.entries()) {
            const { kind } = readCodon(x + y + z, 0, r ? -1 : 1, codonTable)
            reversed[i] =
              kind === 'start' ? START : kind === 'stop' ? STOP : NORMAL
          }
        }
      }
    }
    kindCache.set(codonTable, kinds)
  }
  return kinds
}

function cellChannels(capacity: number): SequenceCellChannels {
  return {
    x: new Uint32Array(capacity),
    x2: new Uint32Array(capacity),
    row: new Uint32Array(capacity),
    color: new Uint32Array(capacity),
    bordered: new Uint32Array(capacity),
    count: 0,
  }
}

function pushCell(
  c: SequenceCellChannels,
  x: number,
  x2: number,
  row: number,
  color: number,
  bordered: boolean,
) {
  const i = c.count++
  c.x[i] = x
  c.x2[i] = x2
  c.row[i] = row
  c.color[i] = color
  c.bordered[i] = bordered ? 1 : 0
}

function trimmed(c: SequenceCellChannels): SequenceCellChannels {
  const { count } = c
  return {
    x: c.x.subarray(0, count),
    x2: c.x2.subarray(0, count),
    row: c.row.subarray(0, count),
    color: c.color.subarray(0, count),
    bordered: c.bordered.subarray(0, count),
    count,
  }
}

/**
 * Every cell of one region's stack, in the row order `rowLayout` gives the
 * region's orientation. `reversed` swaps the stack and which base row carries
 * the complement, so a flipped region encodes differently.
 */
export function encodeSequenceCells(
  data: SequenceRegionData,
  { isDna, palette, ...visibility }: CellEncoding,
  reversed: boolean,
): SequenceCells {
  const { seq, start } = data
  const len = seq.length
  const layout = rowLayout(visibility, reversed)
  const baseRows = layout.filter(r => r.type === 'base').length
  const bases = cellChannels(len * baseRows)
  const codons = cellChannels(
    (Math.floor(len / 3) + 2) * (layout.length - baseRows),
  )
  const codonTable = getGeneticCode(data.geneticCodeId).codonTable
  const codeAt = (i: number) => seq.charCodeAt(i) & ASCII_MASK
  const letterAt = (i: number) => LETTER_INDEX[codeAt(i)]!

  for (const [slot, row] of layout.entries()) {
    if (row.type === 'base') {
      const colors = baseColors(
        baseRowComplemented(row.strand, reversed, isDna),
        isDna,
        palette,
      )
      for (let i = 0; i < len; i++) {
        const color = colors[codeAt(i)]!
        pushCell(bases, start + i, start + i + 1, slot, color, true)
      }
    } else {
      const { frame } = row
      const bg = frameColor(frame, palette).abgr
      const startColor = palette.start.abgr
      const stopColor = palette.stop.abgr
      const kinds = codonKinds(codonTable)[frame < 0 ? 1 : 0]!
      const { frameShift, sliceEnd } = frameShiftBounds(seq, start, frame)
      const lead = Math.min(frameShift, len)
      if (lead > 0) {
        pushCell(codons, start, start + lead, slot, bg, false)
      }
      for (let i = frameShift; i < sliceEnd; i += 3) {
        const kind =
          kinds[codonIndex(letterAt(i), letterAt(i + 1), letterAt(i + 2))]!
        const color =
          kind === START ? startColor : kind === STOP ? stopColor : bg
        pushCell(codons, start + i, start + i + 3, slot, color, true)
      }
      if (sliceEnd < len) {
        pushCell(codons, start + sliceEnd, start + len, slot, bg, false)
      }
    }
  }
  return { bases: trimmed(bases), codons: trimmed(codons) }
}
