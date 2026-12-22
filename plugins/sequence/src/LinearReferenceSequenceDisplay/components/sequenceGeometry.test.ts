import { resolvePalette } from '@jbrowse/core/ui/palette'
import { getGeneticCode } from '@jbrowse/core/util/geneticCodes'

import {
  baseRowComplemented,
  buildColorPalette,
  codonKind,
  codonPhase,
  frameShiftBounds,
  rowCount,
  rowLayout,
  showsLetters,
  visibleCodonRange,
  visibleRange,
} from './sequenceGeometry.ts'

import type { RowVisibility } from './sequenceGeometry.ts'
import type { Frame } from '@jbrowse/core/util'

const standard = getGeneticCode(1).codonTable
const vertebrateMito = getGeneticCode(2).codonTable

const all: RowVisibility = {
  showForward: true,
  showReverse: true,
  showTranslation: true,
}

test('rowLayout forward orientation stacks fwd frames, bases, rev frames', () => {
  expect(rowLayout(all, false)).toEqual([
    { type: 'translation', frame: 3 },
    { type: 'translation', frame: 2 },
    { type: 'translation', frame: 1 },
    { type: 'base', strand: 1 },
    { type: 'base', strand: -1 },
    { type: 'translation', frame: -1 },
    { type: 'translation', frame: -2 },
    { type: 'translation', frame: -3 },
  ])
})

test('rowLayout reversed flips frame ordering', () => {
  expect(rowLayout(all, true)).toEqual([
    { type: 'translation', frame: -3 },
    { type: 'translation', frame: -2 },
    { type: 'translation', frame: -1 },
    { type: 'base', strand: 1 },
    { type: 'base', strand: -1 },
    { type: 'translation', frame: 1 },
    { type: 'translation', frame: 2 },
    { type: 'translation', frame: 3 },
  ])
})

// A flip draws the complement in the top base row, so that row's frames are the
// reverse strand's whether or not the other row shows.
test('every base row carries the frames of the strand its letters show', () => {
  for (const reversed of [false, true]) {
    for (const strand of [1, -1] as const) {
      const rows = rowLayout(
        {
          showForward: strand === 1,
          showReverse: strand === -1,
          showTranslation: true,
        },
        reversed,
      )
      const drawnStrand = baseRowComplemented(strand, reversed, true) ? -1 : 1
      const frames = rows.flatMap(r =>
        r.type === 'translation' ? [Math.sign(r.frame)] : [],
      )
      expect(frames).toEqual([drawnStrand, drawnStrand, drawnStrand])
    }
  }
})

test('a codon is lettered at a third of the zoom a base needs', () => {
  expect(showsLetters(1, 1 / 12)).toBe(true)
  expect(showsLetters(1, 1 / 11)).toBe(false)
  expect(showsLetters(3, 1 / 4)).toBe(true)
  expect(showsLetters(3, 1 / 3.9)).toBe(false)
})

test('rowLayout without translation is just the base rows', () => {
  expect(
    rowLayout(
      { showForward: true, showReverse: false, showTranslation: false },
      false,
    ),
  ).toEqual([{ type: 'base', strand: 1 }])
})

// rowCount is what sizes the track and divides its height into rows, so it has
// to agree with the list the painter walks for every combination — not just the
// ones someone thought to hard-code.
test('rowCount matches the layout it counts, in both orientations', () => {
  for (const showForward of [true, false]) {
    for (const showReverse of [true, false]) {
      for (const showTranslation of [true, false]) {
        const visibility = { showForward, showReverse, showTranslation }
        expect(rowCount(visibility)).toBe(rowLayout(visibility, false).length)
        expect(rowCount(visibility)).toBe(rowLayout(visibility, true).length)
      }
    }
  }
})

test('rowCount is zero only when both base rows are off', () => {
  expect(
    rowCount({
      showForward: false,
      showReverse: false,
      showTranslation: true,
    }),
  ).toBe(0)
  expect(
    rowCount({ showForward: false, showReverse: true, showTranslation: true }),
  ).toBe(4)
})

test('the base row showing the complement swaps under reversal', () => {
  expect(baseRowComplemented(1, false, true)).toBe(false)
  expect(baseRowComplemented(-1, false, true)).toBe(true)
  expect(baseRowComplemented(1, true, true)).toBe(true)
  expect(baseRowComplemented(-1, true, true)).toBe(false)
})

test('a peptide row is never complemented', () => {
  expect(baseRowComplemented(1, true, false)).toBe(false)
  expect(baseRowComplemented(-1, false, false)).toBe(false)
})

test('codonPhase is the offset past the frame grid on either strand', () => {
  expect(codonPhase(0, 1)).toBe(0)
  expect(codonPhase(2, 1)).toBe(2)
  expect(codonPhase(1, 2)).toBe(0)
  expect(codonPhase(0, -3)).toBe(1)
})

test('visibleRange clamps to sequence bounds', () => {
  // block fully inside the fetched region
  expect(visibleRange(110, 120, 100, 50)).toEqual({ start: 10, end: 20 })
  // block extends past both edges -> clamped to [0, seqLen]
  expect(visibleRange(80, 200, 100, 50)).toEqual({ start: 0, end: 50 })
  // fractional edges floor/ceil outward so partial bases still render
  expect(visibleRange(110.4, 119.2, 100, 50)).toEqual({ start: 10, end: 20 })
})

test('frameShiftBounds anchors codons to absolute coordinate mod 3', () => {
  // same frame, regions starting one base apart -> codons land on the same
  // absolute genomic phase regardless of where the region was fetched
  for (const frame of [1, 2, 3, -1, -2, -3] as Frame[]) {
    const a = frameShiftBounds('A'.repeat(30), 30, frame)
    const b = frameShiftBounds('A'.repeat(30), 31, frame)
    expect((30 + a.frameShift) % 3).toBe((31 + b.frameShift) % 3)
  }
})

test('the three reverse frames cover all three phases', () => {
  const phases = [-1, -2, -3].map(
    f =>
      (100 + frameShiftBounds('A'.repeat(30), 100, f as Frame).frameShift) % 3,
  )
  expect([...phases].sort()).toEqual([0, 1, 2])
})

test('visibleCodonRange snaps to the frame grid and clamps to complete codons', () => {
  const seq = 'A'.repeat(30)
  const seqStart = 100
  const { frameShift, sliceEnd } = frameShiftBounds(seq, seqStart, 1)
  const r = visibleCodonRange(
    115,
    125,
    seqStart,
    seq.length,
    frameShift,
    sliceEnd,
  )

  // start is on a codon boundary relative to frameShift
  expect((r.start - frameShift) % 3).toBe(0)
  // never reads past the last complete codon
  expect(r.end).toBeLessThanOrEqual(sliceEnd)
  // includes a codon of slop before the visible window (index 15 -> <= 12)
  expect(r.start).toBeLessThanOrEqual(15)
})

test('codonKind classifies start/stop/normal under the standard code', () => {
  expect(codonKind('ATG', standard)).toBe('start')
  expect(codonKind('TAA', standard)).toBe('stop')
  expect(codonKind('TAG', standard)).toBe('stop')
  expect(codonKind('TGA', standard)).toBe('stop')
  expect(codonKind('AAA', standard)).toBe('normal')
})

test('codonKind stops follow the genetic code (vertebrate mitochondrial)', () => {
  // TGA is Trp (not a stop) and AGA/AGG are stops under the mito code
  expect(codonKind('TGA', vertebrateMito)).toBe('normal')
  expect(codonKind('AGA', vertebrateMito)).toBe('stop')
  expect(codonKind('AGG', vertebrateMito)).toBe('stop')
  // ATG start highlighting is unchanged across codes
  expect(codonKind('ATG', vertebrateMito)).toBe('start')
})

test('translation rows letter mid greys in black', () => {
  const { frames } = buildColorPalette(resolvePalette(), false)
  for (const frame of [1, 2, 3, -1, -2, -3] as const) {
    expect(frames.get(frame)!.text).toBe('rgba(0, 0, 0, 0.87)')
  }
})

test('dark-mode translation rows keep white letters', () => {
  const { frames } = buildColorPalette(resolvePalette({ mode: 'dark' }), false)
  expect(frames.get(3)!.text).toBe('#fff')
})
