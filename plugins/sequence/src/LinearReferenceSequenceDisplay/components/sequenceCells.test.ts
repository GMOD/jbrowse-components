import { resolvePalette } from '@jbrowse/core/ui/palette'
import { getGeneticCode } from '@jbrowse/core/util/geneticCodes'

import { baseCell, codonCell, encodeSequenceCells } from './sequenceCells.ts'
import {
  baseRowComplemented,
  buildColorPalette,
  rowLayout,
} from './sequenceGeometry.ts'

const palette = buildColorPalette(resolvePalette(), true)
const START = 1001

// every triplet of these letters, so each codon and each odd letter in one
// occurs in every frame
const letters = Array.from('ACGTacgtNR-')
const seq = letters
  .flatMap(a => letters.flatMap(b => letters.map(c => a + b + c)))
  .join('')

test.each([
  { reversed: false, geneticCodeId: 1, isDna: true },
  { reversed: true, geneticCodeId: 2, isDna: true },
  { reversed: false, geneticCodeId: 1, isDna: false },
])(
  'every cell takes the color its letter is drawn on (%o)',
  ({ reversed, geneticCodeId, isDna }) => {
    const visibility = {
      showForward: true,
      showReverse: isDna,
      showTranslation: isDna,
    }
    const layout = rowLayout(visibility, reversed)
    const { codonTable } = getGeneticCode(geneticCodeId)
    const { bases, codons } = encodeSequenceCells(
      { seq, start: START, geneticCodeId },
      { ...visibility, isDna, palette },
      reversed,
    )

    const baseColors = Array.from({ length: bases.count }, (_, k) => {
      const row = layout[bases.row[k]!]!
      const complemented =
        row.type === 'base' && baseRowComplemented(row.strand, reversed, isDna)
      return baseCell(seq[bases.x[k]! - START]!, complemented, isDna, palette)
        .color.abgr
    })
    expect([...bases.color]).toEqual(baseColors)

    const whole = Array.from({ length: codons.count }, (_, k) => k).filter(
      k => codons.bordered[k],
    )
    const codonColors = whole.map(k => {
      const row = layout[codons.row[k]!]!
      return row.type === 'translation'
        ? codonCell(seq, codons.x[k]! - START, row.frame, codonTable, palette)
            .color.abgr
        : undefined
    })
    expect(whole.map(k => codons.color[k])).toEqual(codonColors)
    expect(whole.length > 0).toBe(isDna)
  },
)
