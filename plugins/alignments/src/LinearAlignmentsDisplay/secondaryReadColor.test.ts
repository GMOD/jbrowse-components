import { namesToBlock } from '@jbrowse/alignments-core'
import { SAM_FLAG_SECONDARY } from '@jbrowse/cigar-utils'
import { resolvePalette } from '@jbrowse/core/ui/palette'

import {
  RC_PLAIN,
  RC_SECONDARY,
} from '../shaders/slang/read.consts.generated.ts'
import { showChevron } from '../shaders/slang/read.js.generated.ts'
import { getReadColor, readColorCategory, rgb255 } from './colorUtils.ts'
import { buildColorPaletteFromPalette } from './components/alignmentComponentUtils.ts'
import {
  createTestAlignmentsDisplay,
  makeEmptyPileupData,
  makeTestPalette,
} from './testUtils.ts'

import type { WorkerPileupData } from '../RenderAlignmentDataRPC/types.ts'
import type { ColorFieldKind } from '../shared/types.ts'

const palette = makeTestPalette({
  colorPairLR: [0.1, 0.1, 0.1],
  colorFwdStrand: [0.2, 0.2, 0.2],
  colorSecondary: [0.3, 0.3, 0.3],
})

function oneRead(flags: number) {
  return {
    readStrands: Int8Array.of(1),
    readFlags: Uint16Array.of(flags),
    readMapqs: Uint8Array.of(60),
    readInsertSizes: Float32Array.of(0),
    readPairOrientations: Uint8Array.of(0),
    readFillColors: Uint32Array.of(0),
    readInterchrom: Uint8Array.of(0),
  }
}

const secondary = oneRead(SAM_FLAG_SECONDARY)
const primary = oneRead(0)

describe('a secondary alignment under the plain fill', () => {
  test('takes the secondary tint, and a primary keeps the read grey', () => {
    expect(readColorCategory(0, secondary, 'normal')).toBe('secondary')
    expect(getReadColor(0, secondary, 'normal', palette)).toBe(
      rgb255([0.3, 0.3, 0.3]),
    )
    expect(getReadColor(0, primary, 'normal', palette)).toBe(
      rgb255([0.1, 0.1, 0.1]),
    )
  })

  test('keeps the color a coloring field gives it', () => {
    const fields: [ColorFieldKind, string][] = [
      ['strand', 'fwdStrand'],
      ['insertSizeAndOrientation', 'normalInsert'],
      ['mapq', 'mapq'],
      ['tag', 'noTagValue'],
    ]
    for (const [field, category] of fields) {
      expect([field, readColorCategory(0, secondary, field)]).toEqual([
        field,
        category,
      ])
    }
    expect(getReadColor(0, secondary, 'strand', palette)).toBe(
      rgb255([0.2, 0.2, 0.2]),
    )
  })

  test('takes a color written for every read', () => {
    const { display } = createTestAlignmentsDisplay()
    display.applyPlot({ encoding: { color: { value: '#ff0000' } } })
    const { readCategoryColors } = display.colorsIn(resolvePalette())
    expect(readCategoryColors.secondary).toEqual([1, 0, 0])
    expect(readCategoryColors.plain).toEqual([1, 0, 0])
  })

  test('draws its strand arrow exactly where a plain read does', () => {
    for (const featWPx of [4, 40, 400]) {
      for (const pxPerBp of [0.05, 0.5, 5]) {
        expect(
          showChevron(false, pxPerBp, 7, RC_SECONDARY, 0, 0, 0, featWPx),
        ).toBe(showChevron(false, pxPerBp, 7, RC_PLAIN, 0, 0, 0, featWPx))
      }
    }
  })

  test('the theme tints it on both grounds', () => {
    const light = buildColorPaletteFromPalette(resolvePalette())
    const dark = buildColorPaletteFromPalette(
      resolvePalette({ themeName: 'darkMinimal' }),
    )
    expect(rgb255(light.readCategoryColors.secondary)).toBe('rgb(225,230,239)')
    expect(rgb255(dark.readCategoryColors.secondary)).toBe('rgb(124,137,163)')
    expect(dark.readCategoryColors.secondary).not.toEqual(
      dark.readCategoryColors.plain,
    )
  })
})

function readsAt(starts: number[], flags: number[]): WorkerPileupData {
  const n = starts.length
  const readPositions = new Uint32Array(starts.flatMap(s => [s, s + 100]))
  return {
    ...makeEmptyPileupData(),
    readKeys: starts.map((_, i) => `r${i}`),
    ...namesToBlock(starts.map((_, i) => `read${i}`)),
    readPositions,
    readFlags: Uint16Array.from(flags),
    readMapqs: new Uint8Array(n).fill(60),
    readStrands: new Int8Array(n).fill(1),
    readInsertSizes: new Float32Array(n),
    readPairOrientations: new Uint8Array(n),
    segmentPositions: readPositions,
    segmentReadIndices: Uint32Array.from({ length: n }, (_, i) => i),
    segmentEdgeFlags: new Uint8Array(n).fill(3),
    numSegments: n,
  }
}

function readKeyLabels(data: WorkerPileupData) {
  const { view, display } = createTestAlignmentsDisplay()
  view.setWidth(800)
  view.setNewView(10, 0)
  display.setShowLegend(true)
  display.setRpcData(
    0,
    { groups: [{ key: '', label: '', data }] },
    { refName: 'ctgA', start: 0, end: 50_000, assemblyName: 'volvox' },
  )
  return display.colorScales.flatMap(s =>
    s.kind === 'categorical' && s.id === 'reads'
      ? s.entries.map(e => e.label)
      : [],
  )
}

describe('the read key', () => {
  test('names the secondary alignments in view', () => {
    expect(
      readKeyLabels(readsAt([1000, 1050], [0, SAM_FLAG_SECONDARY])),
    ).toEqual(['Reads', 'Secondary alignment'])
  })

  test('leaves them out when none is in view', () => {
    expect(
      readKeyLabels(readsAt([1000, 40_000], [0, SAM_FLAG_SECONDARY])),
    ).toEqual(['Reads'])
  })

  test('leaves them out of a file without one', () => {
    expect(readKeyLabels(readsAt([1000, 1050], [0, 0]))).toEqual(['Reads'])
  })
})
