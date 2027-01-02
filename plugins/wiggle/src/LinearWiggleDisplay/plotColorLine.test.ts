import { plotWrites } from '@jbrowse/core/configuration'
import TimeTraveller from '@jbrowse/core/util/TimeTraveller'
import { getRoot } from '@jbrowse/mobx-state-tree'

import { WIGGLE_NEG_COLOR_DEFAULT, WIGGLE_POS_COLOR_DEFAULT } from '../util.ts'
import { plotColorEdit, plotColorOf } from './plotColorLine.ts'
import { createLoadedDisplay, makeSource } from './testEnv.ts'

import type { WiggleMark } from '../util.ts'

let mockBase: Record<string, unknown> = {}
jest.mock('@jbrowse/core/util/baseDisplayConfig', () => ({
  baseDisplayConfig: () => mockBase,
}))

// Driven off a real display rather than a hand-built ResolvedWiggleColor: what
// the line shows is whatever `wiggleColor` resolved, layout default included,
// and a stand-in would restate the resolution this is checking.
function makeDisplay({
  names = ['a', 'b'],
  rows = true,
  encoding,
  origin,
  mark,
}: {
  names?: string[]
  rows?: boolean
  encoding?: { color: Record<string, unknown> }
  origin?: number
  mark?: WiggleMark
} = {}) {
  return createLoadedDisplay({
    config: {
      rows: { field: rows ? 'source' : '' },
      ...(encoding ? { encoding } : {}),
      ...(origin === undefined ? {} : { origin }),
      ...(mark ? { mark: { type: mark } } : {}),
    },
    regions: [{ sources: names.map(makeSource) }],
  }).display
}

function lineOf(display: ReturnType<typeof makeDisplay>) {
  return plotColorOf(display).line
}

// The whole contract in one call: read the line, write it back unchanged, and
// the colors the plot paints have not moved.
function roundTrips(display: ReturnType<typeof makeDisplay>) {
  const before = lineOf(display)
  display.applyPlot({
    encoding: { color: plotColorOf(display).edit(before) },
  })
  return { before, after: lineOf(display) }
}

describe('what the line reads out', () => {
  it('shows the pair the layout paints where nothing is written', () => {
    expect(lineOf(makeDisplay())).toEqual({
      above: WIGGLE_POS_COLOR_DEFAULT,
      below: WIGGLE_NEG_COLOR_DEFAULT,
      cut: 0,
      mode: 'edit',
    })
  })

  it('shows one color twice for a constant, which is what a flat plot is', () => {
    expect(
      lineOf(makeDisplay({ encoding: { color: { value: '#C8B414' } } })),
    ).toEqual({
      above: '#C8B414',
      below: '#C8B414',
      cut: 0,
      mode: 'edit',
    })
  })

  it('reads a threshold pair out in the order the range holds it', () => {
    const display = makeDisplay({
      encoding: {
        color: { scale: { type: 'threshold', range: ['#2166ac', '#b2182b'] } },
      },
    })

    expect(lineOf(display)).toMatchObject({
      above: '#b2182b',
      below: '#2166ac',
      mode: 'edit',
    })
  })

  // The cut follows the origin until a domain names one, so the line has to
  // say where the color actually changes rather than print a zero.
  it('names the origin as the cut where the domain declares none', () => {
    expect(lineOf(makeDisplay({ origin: 2 })).cut).toBe(2)
    expect(
      lineOf(
        makeDisplay({
          origin: 2,
          encoding: { color: { scale: { type: 'threshold', domain: ['5'] } } },
        }),
      ).cut,
    ).toBe(5)
  })

  // A heatmap's unset color is a ramp through white, and its two ends are the
  // whole of it, so the line edits them and writes the ramp back.
  it('edits a heatmap ramp through white as its two ends', () => {
    const display = makeDisplay({ mark: 'rect' })
    expect(display.scoreGradientPaints).toBe(true)
    expect(lineOf(display)).toMatchObject({ mode: 'edit', cut: 0 })
    display.applyPlot({
      encoding: {
        color: plotColorOf(display).edit({
          above: '#b2182b',
          below: '#2166ac',
        }),
      },
    })
    expect(display.colorSetting.scale).toMatchObject({
      type: undefined,
      range: ['#2166ac', '#b2182b'],
      domainMid: undefined,
    })
    expect(lineOf(display)).toMatchObject({ above: '#b2182b', mode: 'edit' })
  })

  // A threshold on a heatmap paints solid bands, as on bars.
  it('edits a threshold heatmap as the two sides of its cut', () => {
    const display = makeDisplay({
      mark: 'rect',
      encoding: {
        color: { scale: { type: 'threshold', range: ['#2166ac', '#b2182b'] } },
      },
    })
    expect(display.scoreGradientPaints).toBe(false)
    expect(lineOf(display)).toMatchObject({ above: '#b2182b', mode: 'edit' })
    expect(roundTrips(display).after).toEqual(roundTrips(display).before)
  })
})

describe('what the line declines to edit, and why', () => {
  it('reads out a ramp without offering to replace it', () => {
    const display = makeDisplay({
      encoding: { color: { scale: { type: 'linear', scheme: 'viridis' } } },
    })

    expect(lineOf(display)).toMatchObject({
      mode: 'read',
      reason: 'a gradient paints this plot',
    })
  })

  it('hides itself where a color per subtrack paints', () => {
    const display = makeDisplay({ rows: false })

    expect(display.rowPaletteDeals).toBe(true)
    expect(lineOf(display).mode).toBe('hide')
  })

  // Two swatches cannot say four bands, and writing them would drop the two in
  // the middle.
  it('reads out a multi-cut threshold without offering to replace it', () => {
    const display = makeDisplay({
      encoding: {
        color: {
          scale: {
            type: 'threshold',
            domain: ['2', '5', '8'],
            range: ['#111111', '#222222', '#333333', '#444444'],
          },
        },
      },
    })

    expect(display.wiggleColor.cuts).toHaveLength(3)
    expect(lineOf(display)).toMatchObject({
      mode: 'read',
      reason: '3 cuts, a color each',
    })
  })
})

describe('what a swatch writes', () => {
  it('writes the constant where both sides are one color', () => {
    const display = makeDisplay()

    expect(
      plotColorEdit(display.colorSetting, { above: 'green', below: 'green' }),
    ).toEqual({ value: 'green' })
  })

  it('parts a constant into a pair when the sides differ', () => {
    const display = makeDisplay({ encoding: { color: { value: '#C8B414' } } })

    expect(
      plotColorEdit(display.colorSetting, {
        above: '#C8B414',
        below: '#123456',
      }),
    ).toEqual({ scale: { range: ['#123456', '#C8B414'] } })
  })

  // What the nine shipped threshold figures hold: a range and no domain. A
  // `domain` written here would pin the cut at today's origin on every one of
  // them.
  it('leaves an undeclared cut undeclared, so it keeps following the origin', () => {
    const display = makeDisplay({
      origin: 2,
      encoding: {
        color: { scale: { type: 'threshold', range: ['#2166ac', '#b2182b'] } },
      },
    })

    const written = plotColorEdit(display.colorSetting, {
      above: '#b2182b',
      below: '#2166ac',
    })
    expect(written.scale).not.toHaveProperty('domain')

    display.applyPlot({ encoding: { color: written } })
    display.setOrigin(3)
    expect(lineOf(display).cut).toBe(3)
  })

  it("keeps the key's title and names", () => {
    const display = makeDisplay({
      encoding: {
        color: {
          scale: { type: 'threshold', domain: ['2'], names: ['loss', 'gain'] },
          legend: { title: 'log2 ratio' },
        },
      },
    })

    expect(
      plotColorEdit(display.colorSetting, {
        above: '#b2182b',
        below: '#2166ac',
      }),
    ).toMatchObject({
      scale: { names: ['loss', 'gain'] },
      legend: { title: 'log2 ratio' },
    })
  })

  it('parks a declared cut under one color, and parts at it again', () => {
    const display = makeDisplay({
      encoding: {
        color: {
          scale: { type: 'threshold', domain: ['2'], names: ['loss', 'gain'] },
          legend: { title: 'log2 ratio' },
        },
      },
    })

    const { edit, parkable } = plotColorOf(display)
    const flat = edit({ above: 'green', below: 'green' })
    display.parkColor('color', parkable, flat)
    display.applyPlot({ encoding: { color: flat } })
    expect(lineOf(display)).toMatchObject({ above: 'green', below: 'green' })
    expect(
      plotColorOf(display).edit({ above: '#b2182b', below: '#2166ac' }),
    ).toEqual({
      scale: {
        type: 'threshold',
        domain: ['2'],
        range: ['#2166ac', '#b2182b'],
        names: ['loss', 'gain'],
      },
      legend: { title: 'log2 ratio' },
    })
  })

  it('keeps a declared cut', () => {
    const display = makeDisplay({
      encoding: { color: { scale: { type: 'threshold', domain: ['2'] } } },
    })

    expect(
      plotColorEdit(display.colorSetting, {
        above: '#b2182b',
        below: '#2166ac',
      }),
    ).toEqual({
      scale: {
        type: 'threshold',
        domain: ['2'],
        range: ['#2166ac', '#b2182b'],
      },
    })
  })
})

// The one assertion the whole line rests on: every state a shipped config
// holds survives being read into the line and written straight back.
describe('a round trip changes nothing', () => {
  it.each([
    ['nothing written', {}],
    ['a constant', { encoding: { color: { value: '#C8B414' } } }],
    [
      'a threshold pair',
      {
        encoding: {
          color: {
            scale: { type: 'threshold', range: ['#2166ac', '#b2182b'] },
          },
        },
      },
    ],
    [
      'a threshold pair about a declared cut',
      {
        encoding: { color: { scale: { type: 'threshold', domain: ['2'] } } },
        origin: 2,
      },
    ],
    [
      'a threshold pair in density',
      {
        mark: 'rect' as const,
        encoding: {
          color: {
            scale: { type: 'threshold', range: ['#2166ac', '#b2182b'] },
          },
        },
      },
    ],
  ])('%s', (_name, args) => {
    const { before, after } = roundTrips(makeDisplay(args))

    expect(after).toEqual(before)
  })
})

// A channel the swatches wrote, written back unchanged, compares equal to its
// own snapshot, so an untouched dialog adds no session edit.
test.each([
  { value: '#C8B414' },
  { scale: { type: 'threshold', range: ['#2166ac', '#b2182b'] } },
  { scale: { range: ['#2166ac', '#b2182b'] }, legend: { title: 'log2' } },
  {
    scale: {
      type: 'threshold',
      domain: ['2'],
      range: ['#2166ac', '#b2182b'],
      names: ['loss', 'gain'],
    },
  },
])('writing back %j writes nothing', color => {
  const display = makeDisplay({ encoding: { color } })
  const { line, edit } = plotColorOf(display)
  expect(
    plotWrites(display.configuration, { encoding: { color: edit(line) } }),
  ).toEqual({})
})

test("a lone plot resets its color to the config's, and offers to only once it differs", () => {
  const display = makeDisplay({ names: ['a'], rows: false })
  expect(display.plotColorIsCustom).toBe(false)
  display.rowArrangementPlotColor.onSubmit({ above: 'red', below: 'red' })
  expect(display.plotColorIsCustom).toBe(true)
  display.resetPlotColor()
  expect(display.plotColorIsCustom).toBe(false)
  expect(lineOf(display)).toMatchObject({
    above: WIGGLE_POS_COLOR_DEFAULT,
    below: WIGGLE_NEG_COLOR_DEFAULT,
  })
})

test.each([
  ['a constant', { value: '#C8B414' }],
  [
    'a threshold about a declared cut',
    {
      scale: {
        type: 'threshold',
        domain: ['2'],
        range: ['#2166ac', '#b2182b'],
      },
    },
  ],
])('a reset returns to %s the config declares', (_name, color) => {
  mockBase = { encoding: { color } }
  const display = makeDisplay({
    names: ['a'],
    rows: false,
    encoding: { color },
  })
  const declared = lineOf(display)
  expect(display.plotColorIsCustom).toBe(false)
  display.rowArrangementPlotColor.onSubmit({ above: 'red', below: 'red' })
  expect(display.plotColorIsCustom).toBe(true)
  display.resetPlotColor()
  expect(lineOf(display)).toEqual(declared)
  expect(display.plotColorIsCustom).toBe(false)
  mockBase = {}
})

test('a pick after a reset brings back none of the cuts the reset dropped', () => {
  const display = makeDisplay({ names: ['a'], rows: false })
  const cuts = {
    scale: {
      type: 'threshold',
      domain: ['5', '10'],
      range: ['blue', 'grey', 'red'],
    },
  }
  display.applyPlot({ encoding: { color: cuts } })
  display.parkColor('color', plotColorOf(display).parkable, {})
  display.resetPlotColor()
  display.rowArrangementPlotColor.onSubmit({ above: 'red', below: 'black' })
  expect(lineOf(display)).toEqual({
    above: 'red',
    below: 'black',
    cut: 0,
    mode: 'edit',
  })
})

test('the axis row is named by the plot in force', () => {
  const display = makeDisplay()
  expect(display.scoreAxisLabel).toBe('Y axis')
  display.setMark('rect')
  expect(display.scoreAxisLabel).toBe('Score range')
})

describe('the drawer under subtrack colors', () => {
  it('shows the plot color line, saying the row colors paint', () => {
    const display = makeDisplay({ rows: false })
    expect(display.rowArrangementPlotColor).toMatchObject({
      mode: 'edit',
      reason: 'row colors paint the plot; a pick here replaces them',
    })
  })

  it('Color by an attribute clears a written plot color in the same action, and one undo restores both', () => {
    jest.useFakeTimers()
    const display = createLoadedDisplay({
      config: {
        rows: { field: '' },
        encoding: { color: { value: '#C8B414' } },
      },
      regions: [
        {
          sources: [
            { ...makeSource('a'), group: 'x' },
            { ...makeSource('b'), group: 'y' },
          ],
        },
      ],
    }).display
    // The app's history targets the session, which holds the track config
    // the drawer writes; this bare harness keeps that config in a root of its
    // own
    const undo = TimeTraveller.create(
      { undoIdx: -1, targetPath: '' },
      { targetStore: getRoot(display.configuration) },
    )
    undo.initialize()
    display.colorRowsBy('group')
    expect(display.rowColorChoice).toBe('group')
    expect(display.rowColorPaintsMarks).toBe(true)
    expect(display.markSources.map(s => s.color)).toEqual(
      ['x', 'y'].map(v => display.dealtValueColors.get(v)),
    )
    jest.advanceTimersByTime(300)
    expect(undo.history).toHaveLength(2)
    undo.undo()
    expect(display.rowColorChoice).toBe('')
    expect(display.rowColorPaintsMarks).toBe(false)
    expect(display.colorSetting.value).toBe('#C8B414')
    jest.useRealTimers()
  })

  it('Color by Subtrack clears a written plot color, and one undo restores both', () => {
    jest.useFakeTimers()
    const display = createLoadedDisplay({
      config: {
        rows: { field: '' },
        encoding: { color: { value: '#C8B414' } },
      },
      regions: [{ sources: [makeSource('a'), makeSource('b')] }],
    }).display
    const undo = TimeTraveller.create(
      { undoIdx: -1, targetPath: '' },
      { targetStore: getRoot(display.configuration) },
    )
    undo.initialize()
    expect(display.rowColorChoice).toBe('')
    display.colorRowsBy('name')
    expect(display.rowColorChoice).toBe('name')
    expect(display.rowColorPaintsMarks).toBe(true)
    jest.advanceTimersByTime(300)
    expect(undo.history).toHaveLength(2)
    undo.undo()
    expect(display.rowColorChoice).toBe('')
    expect(display.rowColorPaintsMarks).toBe(false)
    expect(display.colorSetting.value).toBe('#C8B414')
    jest.useRealTimers()
  })

  it("Reset to defaults after None brings back the overlay's subtrack colors", () => {
    const display = makeDisplay({ rows: false })
    expect(display.rowColorChoice).toBe('name')
    display.colorRowsBy('')
    expect(display.rowColorChoice).toBe('')
    expect(display.rowColorChoiceIsCustom).toBe(true)
    display.resetRowDefaults()
    expect(display.rowColorChoice).toBe('name')
    expect(display.rowColorChoiceIsCustom).toBe(false)
  })

  it("the two resets the drawer makes return the config's plot color after Color by", () => {
    const encoding = { color: { value: '#C8B414' } }
    mockBase = { encoding }
    const display = makeDisplay({ rows: false, encoding })
    expect(display.plotColorIsCustom).toBe(false)
    display.colorRowsBy('group')
    expect(display.plotColorIsCustom).toBe(true)
    display.resetRowDefaults()
    display.resetPlotColor()
    expect(display.plotColorIsCustom).toBe(false)
    expect(display.colorSetting.value).toBe('#C8B414')
    expect(display.rowColorPaintsMarks).toBe(false)
    mockBase = {}
  })

  it('None leaves a written plot color alone', () => {
    const display = createLoadedDisplay({
      config: {
        rows: { field: '', color: 'group' },
        encoding: { color: { value: '#C8B414' } },
      },
      regions: [{ sources: [{ ...makeSource('a'), group: 'x' }] }],
    }).display
    display.colorRowsBy('')
    expect(display.colorSetting.value).toBe('#C8B414')
  })
})
