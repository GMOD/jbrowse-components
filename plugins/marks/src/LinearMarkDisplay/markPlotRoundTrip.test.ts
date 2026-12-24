import { getSession } from '@jbrowse/core/util'

import { channelEdit, draftMarks, withChannel } from './markEdit.ts'
import { markProblems } from './markProblems.ts'
import { filterEntryText, filterOfMark, withSplitField } from './plotEdit.ts'
import { createTestEnvironment } from './testEnv.ts'

import type { MarkPlot } from './markPlot.ts'

const PLOT: MarkPlot = {
  marks: [
    { mark: 'bar', encoding: { y: 'score', color: { field: 'strand' } } },
    {
      mark: 'bar',
      encoding: { y: 'count' },
      transform: [
        { type: 'bin', step: 'auto' },
        { type: 'aggregate', ops: [{ op: 'count' }] },
      ],
      minBpPerPx: 100,
    },
  ],
  facet: { field: 'strand' },
}

function displayOn(config: Record<string, unknown> = {}) {
  return createTestEnvironment(config).createDisplay().display
}

// `stripDefault` is what keeps the box readable: a slot at its default is
// absent from the snapshot, so a `bar` mark does not name itself and the
// box opens on what the author wrote rather than on forty default slots — an
// aggregate's default op strips to `{}`, while `step: "auto"` is not a default
// and stays. A one-member color prints as the shorthand a config file writes;
// a facet stays an object, its sort written beside the field (ADR-257).
it('opens on what a config declared, with the defaults left off', () => {
  const display = displayOn(PLOT)
  expect(display.plot).toEqual({
    marks: [
      { encoding: { y: 'score', color: 'strand' } },
      {
        encoding: { y: 'count' },
        transform: [
          { type: 'bin', step: 'auto' },
          { type: 'aggregate', ops: [{}] },
        ],
        minBpPerPx: 100,
      },
    ],
    facet: { field: 'strand' },
  })
})

it("prints a mark as its type alone unless it writes a line's interpolate", () => {
  const display = displayOn({
    marks: [
      { mark: { type: 'point' }, encoding: { y: 'score' } },
      {
        mark: { type: 'line', interpolate: 'linear' },
        encoding: { y: 'score' },
      },
    ],
  })
  expect(display.plot.marks).toEqual([
    { mark: 'point', encoding: { y: 'score' } },
    { mark: { type: 'line', interpolate: 'linear' }, encoding: { y: 'score' } },
  ])
  expect(display.markEntries.map(m => m.interpolate)).toEqual([
    'step',
    'linear',
  ])
})

// The property the box exists for: applying what it shows is a round trip, so
// a setting the editor never displayed cannot be dropped by using it.
it('applying the plot it shows changes nothing and reports nothing unapplied', () => {
  const display = displayOn(PLOT)
  const before = structuredClone(display.plot)
  display.applyPlot(before)
  expect(display.plot).toEqual(before)
  const report = display.applyDisplaySettings(before)
  expect(report).toMatchObject({ unapplied: [], failed: [] })
  expect(display.plot).toEqual(before)
})

it('writes a plot the box lifted, and the display draws by it', () => {
  const display = displayOn()
  const next: MarkPlot = {
    marks: [{ mark: 'point', encoding: { y: 'score' } }],
  }
  display.applyPlot(next)
  expect(display.markTypes).toEqual(['point'])
  expect(display.configNotices).toEqual([])
})

it('a null clears the setting rather than writing an empty one', () => {
  const display = displayOn({ facet: { field: 'strand' } })
  expect(display.plot.facet).toBeDefined()
  display.applyPlot({ facet: null })
  expect(display.plot.facet).toBeUndefined()
})

// The box and the corner notice read one function over one lift, so they
// cannot disagree about what a plot says.
it('says through the corner notice exactly what the box would say', () => {
  const display = displayOn({ marks: [{ mark: 'bar' }], rows: 'source' })
  expect(display.plotProblems(display.plot)).toEqual(display.configNotices)
  expect(
    markProblems(display.liftMarkPlot(display.plot)).map(p => p.rule),
  ).toContain('mark-without-value')
})

// The banding example in markRowsConfigSchema.ts: the form reads the row
// attributes and the display's own color the corner notice reads.
it("checks a draft with the rows' attributes and the display's color", () => {
  const display = displayOn({
    marks: [{ mark: 'rect' }],
    rows: {
      field: 'source',
      groups: [
        { match: '^CLUP', group: 'Wolf' },
        { match: '^CLAT', group: 'Coyote' },
      ],
    },
    facet: 'group',
    encoding: { color: { field: 'score', scale: { type: 'threshold' } } },
  })
  const rules = markProblems(display.liftMarkPlot(display.plot)).map(
    p => p.rule,
  )
  expect(rules).not.toContain('rows-beside-facet')
  expect(rules).toContain('threshold-no-cuts')
})

it('an edit to a constant callback or a label in the form applies as that constant', () => {
  const display = displayOn({
    marks: [
      { mark: 'rect', encoding: { color: { value: "jexl:'red'" } } },
      { mark: 'text', encoding: { text: { value: 'Peak' } } },
    ],
  })
  const [rect, text] = draftMarks(display.plot)
  expect(channelEdit(rect!, 'color').value).toBe("jexl:'red'")
  expect(channelEdit(text!, 'text').value).toBe('Peak')
  const fields = { numeric: [], categorical: [] }
  display.applyPlot({
    marks: [
      withChannel(rect!, 'color', "jexl:'blue'", fields),
      withChannel(text!, 'text', 'Peaks', fields),
    ],
  })
  expect(draftMarks(display.plot).map(mark => mark.encoding)).toEqual([
    { color: { value: "jexl:'blue'" } },
    { text: { value: 'Peaks' } },
  ])
})

it("an emptied facet field applies as the menu's does, keeping the facet's own steps", () => {
  const facet = {
    field: 'strand',
    sort: ['1'],
    transform: [{ type: 'pileup' }],
  }
  const form = displayOn({ ...PLOT, facet })
  const menu = displayOn({ ...PLOT, facet })
  form.applyPlot(withSplitField(form.plot, 'facet', ''), { whole: true })
  menu.facetByField('')
  expect(form.plot.facet).toEqual({ transform: [{ type: 'pileup' }] })
  expect(form.plot).toEqual(menu.plot)
})

it('opens the form on a text draft as it loads, a null test dropped and a range as its bounds', () => {
  const display = displayOn(PLOT)
  const queued = jest.spyOn(getSession(display), 'queueDialog')
  display.openPlotForm({
    marks: [
      {
        mark: 'bar',
        encoding: { y: 'score' },
        filter: [
          { field: 'score', gte: 5, oneOf: null },
          { field: 'end', range: [100, 500] },
          { field: 'jexl:feature.score > 1', equal: true },
        ],
      },
    ],
  })
  const [, props] = queued.mock.calls[0]![0](() => {}) as [
    unknown,
    { seed: MarkPlot },
  ]
  const [mark] = draftMarks(props.seed)
  expect(filterOfMark(mark!).map(filterEntryText)).toEqual([
    'score ≥ 5',
    'end ≥ 100 and end ≤ 500',
    'jexl:feature.score > 1',
  ])
})
