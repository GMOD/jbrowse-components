import { rowPaletteColorAt } from '@jbrowse/core/ui/colors'

import { createLoadedDisplay, makeSource } from './testEnv.ts'

import type { WiggleMark } from '../util.ts'
import type { WiggleSourceData } from '@jbrowse/wiggle-core'

function makeDisplay({
  sources = ['a', 'b', 'c'].map(makeSource),
  rows = true,
  mark,
  config = {},
}: {
  sources?: WiggleSourceData[]
  rows?: boolean
  mark?: WiggleMark
  config?: { rows?: Record<string, unknown> } & Record<string, unknown>
} = {}) {
  return createLoadedDisplay({
    config: {
      ...config,
      rows: { ...config.rows, field: rows ? 'source' : '' },
      ...(mark ? { mark: { type: mark } } : {}),
    },
    regions: [{ sources }],
  }).display
}

function rowColors(display: ReturnType<typeof makeDisplay>) {
  return display.markSources.map(s => s.color)
}

const TABLEAU = [0, 1, 2].map(rowPaletteColorAt)

describe('an overlay of several subtracks deals tableau10 by name', () => {
  it('deals each subtrack a color, painted on both sides of the cut', () => {
    const display = makeDisplay({ rows: false })
    expect(display.sharesPanel).toBe(true)
    expect(display.rowPaletteDeals).toBe(true)
    expect(rowColors(display)).toEqual(TABLEAU)
    expect(display.rowPaletteDeals).toBe(true)
    expect(display.rowColorChoice).toBe('name')
  })

  it('deals in the subtracks’ own order, whatever order the config declares', () => {
    const display = makeDisplay({
      rows: false,
      config: { rows: { sort: ['c', 'a', 'b'] } },
    })
    expect(display.markSources.map(s => s.name)).toEqual(['c', 'a', 'b'])
    expect(rowColors(display)).toEqual([TABLEAU[2], TABLEAU[0], TABLEAU[1]])
  })

  it('deals nothing under None, every subtrack in the plot color', () => {
    const display = makeDisplay({
      rows: false,
      config: { rows: { color: { scale: { unknown: '' } } } },
    })
    expect(rowColors(display)).toEqual([undefined, undefined, undefined])
    expect(display.rowColorChoice).toBe('')
  })

  it("greys the subtracks rows.colors leave out under rows.color's unknown", () => {
    const display = makeDisplay({
      rows: false,
      config: {
        rows: {
          colors: { b: '#123456' },
          color: { scale: { unknown: '#cccccc' } },
        },
      },
    })
    expect(rowColors(display)).toEqual(['#cccccc', '#123456', '#cccccc'])
  })

  // A declared color paints the plot, so nothing deals over it.
  it('deals nothing over a declared color', () => {
    const display = makeDisplay({
      rows: false,
      config: { encoding: { color: { value: 'darkgreen' } } },
    })
    expect(display.rowPaletteDeals).toBe(false)
    expect(display.rowPaletteDeals).toBe(false)
    expect(rowColors(display)).toEqual([undefined, undefined, undefined])
  })

  it('deals nothing while a gradient paints', () => {
    const display = makeDisplay({ rows: false, mark: 'rect' })
    expect(display.rowPaletteDeals).toBe(false)
    expect(display.rowColorChoice).toBe('')
  })
})

// A lone plot has nothing to be told apart from, so it keeps the red below its
// baseline.
it('a lone subtrack keeps the pos/neg pair', () => {
  const display = makeDisplay({ sources: [makeSource('a')], rows: false })
  expect(display.sharesPanel).toBe(false)
  expect(display.rowPaletteDeals).toBe(false)
  expect(rowColors(display)).toEqual([undefined])
})

// Each subtrack has a row of its own, so each draws in the plot color unless
// rows.colors or the file gives it one.
describe('a row per subtrack deals no palette', () => {
  it('draws every row in the plot color', () => {
    const display = makeDisplay()
    expect(display.rowPaletteDeals).toBe(false)
    expect(rowColors(display)).toEqual([undefined, undefined, undefined])
    expect(display.rowColorChoice).toBe('')
  })

  it('paints a row rows.colors or the file gives a color', () => {
    const display = makeDisplay({
      sources: [
        makeSource('a'),
        makeSource('b'),
        { ...makeSource('c'), color: '#0c0c0c' },
      ],
      config: { rows: { colors: { b: '#123456' } } },
    })
    expect(rowColors(display)).toEqual([undefined, '#123456', '#0c0c0c'])
  })

  it('plots a color set on one subtrack, the rest unchanged', () => {
    const display = makeDisplay()
    display.applyRowEdits(display.arrangedRows, {
      color: { field: 'name' },
      colors: { b: '#123456' },
    })
    expect(rowColors(display)).toEqual([undefined, '#123456', undefined])
    expect(display.rowColorChoice).toBe('')
  })
})

// A drag passes no color object, so the config's own stands.
it('a reorder writes no color', () => {
  const display = makeDisplay({ rows: false })
  display.applyRowEdits([...display.arrangedRows].reverse())
  expect(display.rowColorIsCustom).toBe(false)
  expect(display.markSources.map(s => s.color)).toEqual([...TABLEAU].reverse())
})
