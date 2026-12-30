import fs from 'node:fs'

import { getSnapshot } from '@jbrowse/mobx-state-tree'
import { MAX_COLOR_CUTS } from '@jbrowse/render-core/shaders/markColorConsts'

import { configSchemaFactory } from './configSchema.ts'
import { markPlotSettingsOf } from './markPlot.ts'
import { MARK_RULES, markProblems, problemText } from './markProblems.ts'
import { MAX_THRESHOLD_CUTS } from './markVocabulary.ts'

import type {
  FacetSnapshot,
  MarkProblem,
  MarkSnapshot,
  RowsSnapshot,
  StepSnapshot,
} from './markProblems.ts'

const schema = configSchemaFactory()
const reached = new Set<string>()

// The list as the display reads it: the schema's own lift, defaults left off.
function problemsOf(
  marks: unknown[],
  facet?: unknown,
  transform?: unknown[],
  rows?: unknown,
  yScale?: unknown,
): MarkProblem[] {
  const conf = schema.create({
    displayId: 'd',
    marks,
    ...(facet ? { facet } : {}),
    ...(transform ? { transform } : {}),
    ...(rows ? { rows } : {}),
    ...(yScale ? { encoding: { y: { scale: yScale } } } : {}),
  })
  const snap: {
    marks?: MarkSnapshot[]
    facet?: FacetSnapshot
    transform?: StepSnapshot[]
    rows?: RowsSnapshot
  } = getSnapshot(conf)
  const lifted = snap.marks ?? []
  const problems = markProblems({
    ...snap,
    marks: lifted,
    axis: markPlotSettingsOf(conf).axis,
  })
  for (const { rule } of problems) {
    reached.add(rule)
  }
  return problems
}

function found(
  marks: unknown[],
  facet?: unknown,
  transform?: unknown[],
  rows?: unknown,
  yScale?: unknown,
) {
  return problemsOf(marks, facet, transform, rows, yScale).map(
    p => `${p.level} ${p.rule} mark ${p.mark} ${p.slot}`,
  )
}

const COVERAGE = {
  mark: 'bar',
  transform: [{ type: 'coverage' }],
  encoding: { y: 'coverage' },
}
const PILEUP = { mark: 'rect', transform: [{ type: 'pileup' }] }

interface ShippedConfig {
  tracks: {
    trackId: string
    displays?: {
      type: string
      marks?: unknown[]
      facet?: unknown
      transform?: unknown[]
      rows?: unknown
    }[]
  }[]
}

const SHIPPED = [
  'test_data/volvox/config_marks.json',
  'test_data/alu_age/config.json',
  'demos/read_marks/config.json',
]

test.each(SHIPPED)('%s draws every mark it declares as written', path => {
  const config = JSON.parse(
    fs.readFileSync(`${__dirname}/../../../../${path}`, 'utf8'),
  ) as ShippedConfig
  const displays = config.tracks.flatMap(t =>
    (t.displays ?? [])
      .filter(d => d.type === 'LinearMarkDisplay')
      .map(d => ({ trackId: t.trackId, ...d })),
  )
  expect(displays.length).toBeGreaterThan(0)
  expect(
    displays.flatMap(d =>
      problemsOf(d.marks ?? [], d.facet, d.transform, d.rows).map(
        p => `${d.trackId}: ${problemText(p)}`,
      ),
    ),
  ).toEqual([])
})

test('the guide examples have no problems', () => {
  expect(
    found([
      { mark: 'bar', encoding: { y: 'score' }, maxBpPerPx: 100 },
      {
        mark: 'bar',
        transform: [
          { type: 'bin', step: 'auto' },
          { type: 'aggregate', ops: [{ op: 'count' }] },
        ],
        encoding: { y: 'count' },
        minBpPerPx: 100,
      },
    ]),
  ).toEqual([])
  expect(found([PILEUP])).toEqual([])
  expect(found([COVERAGE])).toEqual([])
})

test('a bar or point naming no y, with no step writing one, draws nothing', () => {
  expect(
    problemsOf([{ mark: 'bar' }, { mark: 'point', encoding: {} }]),
  ).toEqual(
    [0, 1].map(mark => ({
      rule: 'mark-without-value',
      level: 'error',
      mark,
      slot: 'encoding.y',
      message: `a ${mark === 0 ? 'bar' : 'point'} stands at a value, and names no y field while no step before it writes one — a coverage, or an aggregate with one op — so it draws nothing`,
    })),
  )
  expect(found([{ mark: 'rect' }])).toEqual([])
})

test("a step's output is the y a bar leaves unwritten", () => {
  const count = { type: 'aggregate', ops: [{ op: 'count' }] }
  expect(found([{ mark: 'bar', transform: [{ type: 'coverage' }] }])).toEqual(
    [],
  )
  expect(found([{ mark: 'point', transform: [count] }])).toEqual([])
  expect(found([{ mark: 'bar' }], undefined, [{ type: 'coverage' }])).toEqual(
    [],
  )
  expect(found([{ mark: 'bar' }], { field: 'HP', transform: [count] })).toEqual(
    [],
  )
  expect(
    found([
      {
        mark: 'bar',
        transform: [
          {
            type: 'aggregate',
            ops: [{ op: 'count' }, { op: 'mean', field: 'score' }],
          },
        ],
      },
    ]),
  ).toEqual(['error mark-without-value mark 0 encoding.y'])
})

test('a channel the mark does not read waits unread', () => {
  expect(found([{ mark: 'rect', encoding: { y: 'score' } }])).toEqual([
    'warning unread-channel mark 0 encoding.y',
  ])
  expect(
    found([
      {
        mark: 'bar',
        encoding: { y: 'score', shape: { value: 'triangle-down' } },
      },
    ]),
  ).toEqual(['warning unread-channel mark 0 encoding.shape'])
  expect(
    found([{ mark: 'bar', encoding: { y: 'score', text: 'id' } }]),
  ).toEqual(['warning unread-channel mark 0 encoding.text'])
  // a text mark reads y, row, color and text, and stands with or without a y
  expect(
    found([{ mark: 'text', encoding: { y: 'score', text: 'name' } }]),
  ).toEqual([])
  expect(
    found([{ mark: 'text', encoding: { row: 'row', text: 'name' } }]),
  ).toEqual([])
  expect(
    found([
      { mark: 'text', encoding: { text: 'name', shape: { value: 'diamond' } } },
    ]),
  ).toEqual(['warning unread-channel mark 0 encoding.shape'])
})

test('a text channel takes a field or a constant value, and names the pair', () => {
  expect(found([{ mark: 'text', encoding: { text: 'name' } }])).toEqual([])
  expect(
    found([{ mark: 'text', encoding: { text: { field: 'id' } } }]),
  ).toEqual([])
  expect(
    found([{ mark: 'text', encoding: { text: { value: 'VHL' } } }]),
  ).toEqual([])
  expect(
    found([
      { mark: 'text', encoding: { text: { value: 'VHL', field: 'id' } } },
    ]),
  ).toEqual(['warning value-beside-field mark 0 encoding.text.value'])
  expect(
    found([{ mark: 'bar', encoding: { y: 'score', text: { value: 'VHL' } } }]),
  ).toEqual(['warning unread-channel mark 0 encoding.text'])
})

test('a width on a mark that draws none waits unread, and a point or a rule reads a number alone', () => {
  expect(found([{ mark: 'rect', encoding: { size: 8 } }])).toEqual([
    'warning unread-size mark 0 encoding.size',
  ])
  expect(found([{ mark: 'rect', encoding: { strokeWidth: 8 } }])).toEqual([
    'warning unread-size mark 0 encoding.strokeWidth',
  ])
  expect(found([{ mark: 'point', encoding: { y: 'score', size: 8 } }])).toEqual(
    [],
  )
  expect(found([{ mark: 'link', encoding: { strokeWidth: 3 } }])).toEqual([])
  expect(
    found([{ mark: 'rule', encoding: { y: 'score', strokeWidth: 'score' } }]),
  ).toEqual(['warning unread-channel mark 0 encoding.strokeWidth.field'])
  expect(
    found([
      {
        mark: 'link',
        encoding: { strokeWidth: { value: 3, field: 'score' } },
      },
    ]),
  ).toEqual([])
})

// Vega-Lite's `size` is a point's and `strokeWidth` a stroked mark's, so the
// other one on either type is named rather than read.
test("a stroked mark's size and a point's strokeWidth name the width channel the type reads", () => {
  expect(found([{ mark: 'link', encoding: { size: 3 } }])).toEqual([
    'warning unread-channel mark 0 encoding.size',
  ])
  expect(found([{ mark: 'rule', encoding: { y: 'score', size: 3 } }])).toEqual([
    'warning unread-channel mark 0 encoding.size',
  ])
  expect(
    found([{ mark: 'point', encoding: { y: 'score', strokeWidth: 3 } }]),
  ).toEqual(['warning unread-channel mark 0 encoding.strokeWidth'])
})

test('an interpolate on a mark that joins nothing waits unread', () => {
  expect(
    found([
      {
        mark: { type: 'bar', interpolate: 'linear' },
        encoding: { y: 'score' },
      },
    ]),
  ).toEqual(['warning unread-mark-member mark 0 mark.interpolate'])
  expect(found([{ mark: { type: 'rect', interpolate: 'arc' } }])).toEqual([
    'warning unread-mark-member mark 0 mark.interpolate',
  ])
  expect(
    found([
      {
        mark: { type: 'line', interpolate: 'linear' },
        encoding: { y: 'score' },
      },
    ]),
  ).toEqual([])
  expect(found([{ mark: { type: 'link', interpolate: 'arc' } }])).toEqual([])
  expect(found([{ mark: { type: 'link', interpolate: 'linear' } }])).toEqual([])
  expect(found([{ mark: 'line', encoding: { y: 'score' } }])).toEqual([])
})

test("an interpolate the mark's type does not draw is named with what it draws instead", () => {
  const problems = problemsOf([
    { mark: { type: 'line', interpolate: 'dome' }, encoding: { y: 'score' } },
    { mark: { type: 'link', interpolate: 'step' } },
  ])
  expect(problems.map(problemText)).toEqual([
    'mark 0 mark.interpolate: a line interpolates step or linear, so dome draws as step',
    'mark 1 mark.interpolate: a link interpolates dome, arc, nested or linear, so step draws as dome',
  ])
})

test('a bandPosition off its own base, and a nested link at a y, are named', () => {
  const link = (mark: object, encoding = {}) =>
    found([{ mark: { type: 'link', ...mark }, encoding }])
  for (const bandPosition of [-0.5, 5]) {
    expect(link({ bandPosition })).toEqual([
      'warning band-position mark 0 mark.bandPosition',
    ])
  }
  for (const bandPosition of [0, 0.5, 1]) {
    expect(link({ bandPosition })).toEqual([])
  }
  expect(link({ interpolate: 'nested' }, { y: 'score' })).toEqual([
    'warning mark-interpolate mark 0 mark.interpolate',
  ])
  expect(link({ interpolate: 'arc' }, { y: 'score' })).toEqual([])
})

// A link's `value` is optional, so a step filling its y is the other spelling
// of the same thing: `linkApexPx` returns the value height before it reads the
// shape, whichever wrote it.
test('a nested link at a y a step filled is named too', () => {
  const nested = (transform: unknown[]) =>
    found([
      { mark: { type: 'link', interpolate: 'nested' }, transform },
    ]).concat(
      found([{ mark: { type: 'link', interpolate: 'nested' } }], undefined, [
        ...transform,
      ]),
    )
  expect(nested([{ type: 'coverage' }])).toEqual([
    'warning mark-interpolate mark 0 mark.interpolate',
    'warning mark-interpolate mark 0 mark.interpolate',
  ])
  expect(nested([{ type: 'aggregate', ops: [{ op: 'count' }] }])).toEqual([
    'warning mark-interpolate mark 0 mark.interpolate',
    'warning mark-interpolate mark 0 mark.interpolate',
  ])
  expect(nested([{ type: 'pileup' }])).toEqual([])
})

test('a rect height outside its band is named', () => {
  const rect = (band: number) =>
    found([{ mark: { type: 'rect', height: { band } } }])
  expect(rect(1.5)).toEqual(['warning band-position mark 0 mark.height.band'])
  expect(rect(0)).toEqual([])
  expect(rect(0.8)).toEqual([])
})

test('a bandPosition is a link s alone', () => {
  expect(
    found([
      { mark: { type: 'link', interpolate: 'nested', bandPosition: 0.5 } },
    ]),
  ).toEqual([])
  expect(found([{ mark: { type: 'rect', bandPosition: 0.5 } }])).toEqual([
    'warning unread-mark-member mark 0 mark.bandPosition',
  ])
})

test('a gapBp on a mark that draws no linear line waits unread', () => {
  expect(
    found([{ mark: { type: 'point', gapBp: 5000 }, encoding: { y: 'score' } }]),
  ).toEqual(['warning unread-mark-member mark 0 mark.gapBp'])
  expect(
    found([{ mark: { type: 'line', gapBp: 5000 }, encoding: { y: 'score' } }]),
  ).toEqual(['warning unread-mark-member mark 0 mark.gapBp'])
  expect(
    found([
      {
        mark: { type: 'line', interpolate: 'linear', gapBp: 5000 },
        encoding: { y: 'score' },
      },
    ]),
  ).toEqual([])
})

test("a window's frame is two whole row offsets or null, in order", () => {
  const frameOf = (frame: unknown) =>
    found([
      {
        mark: 'line',
        encoding: { y: 'mean_score' },
        transform: [
          { type: 'window', frame, ops: [{ op: 'mean', field: 'score' }] },
        ],
      },
    ])
  for (const frame of [
    [-10, 10],
    [null, 0],
    [0, null],
    [null, null],
    [3, 3],
  ]) {
    expect(frameOf(frame)).toEqual([])
  }
  for (const frame of [[-10, '10'], 10, [5, -5], [-1.5, 2], [-10]]) {
    expect(frameOf(frame)).toEqual([
      'warning window-frame mark 0 transform.0.frame',
    ])
  }
})

test('a height on a mark that draws no span waits unread, unless it is the default', () => {
  expect(
    found([
      {
        mark: { type: 'bar', height: { band: 0.8 } },
        encoding: { y: 'score' },
      },
    ]),
  ).toEqual(['warning unread-mark-member mark 0 mark.height'])
  expect(
    found([
      { mark: { type: 'bar', height: { band: 1 } }, encoding: { y: 'score' } },
    ]),
  ).toEqual([])
  expect(found([{ mark: { type: 'rect', height: { band: 0.8 } } }])).toEqual([])
})

test('a valued mark beside a packed span is told it stands in the first row, unless they never draw together or a facet bands them', () => {
  expect(problemsOf([COVERAGE, PILEUP]).map(problemText)).toEqual([
    'mark 0 encoding.row: stands in the first of the rows mark 1 bands the plot into, its axis repeated per row',
  ])
  expect(found([COVERAGE, PILEUP])).toEqual([
    'warning value-beside-rows mark 0 encoding.row',
  ])
  expect(
    found([
      { ...COVERAGE, minBpPerPx: 20 },
      { ...PILEUP, maxBpPerPx: 20 },
    ]),
  ).toEqual([])
  expect(found([COVERAGE, PILEUP], 'HP')).toEqual([])
})

test('two marks packing rows of their own are pointed at one shared pileup', () => {
  const filtered = (expr: string) => ({
    mark: 'rect',
    transform: [{ type: 'filter', expr }, { type: 'pileup' }],
  })
  expect(found([filtered('jexl:a'), filtered('jexl:b')])).toEqual([
    'warning two-packings mark 1 transform',
  ])
})

test('a y the steps do not write names what they leave', () => {
  expect(
    problemsOf([
      {
        mark: 'bar',
        transform: [{ type: 'bin', step: 1000 }, { type: 'aggregate' }],
        encoding: { y: 'score' },
      },
    ]).map(problemText),
  ).toEqual([
    'mark 0 encoding.y: reads "score", which no step before it writes; they leave refName, start, end',
  ])
  expect(
    found([
      {
        mark: 'bar',
        transform: [
          { type: 'aggregate', ops: [{ op: 'mean', field: 'score' }] },
          { type: 'formula', expr: 'jexl:feature.mean_score*2', as: 'twice' },
        ],
        encoding: { y: 'twice' },
      },
    ]),
  ).toEqual([])
  expect(
    found([{ ...COVERAGE, encoding: { y: 'jexl:feature.coverage' } }]),
  ).toEqual([])
  expect(
    found([
      {
        mark: 'bar',
        transform: [{ type: 'coverage', as: 'depth' }],
        encoding: { y: 'coverage' },
      },
    ]),
  ).toEqual(['error unwritten-y mark 0 encoding.y'])
  // a rect reads no y, so the one it still names is unread and no more
  expect(
    found([
      {
        mark: 'rect',
        transform: [{ type: 'coverage' }],
        encoding: { y: 'score' },
      },
    ]),
  ).toEqual(['warning unread-channel mark 0 encoding.y'])
  // A bin behind the step that made the features writes its edges too.
  expect(
    found([
      {
        mark: 'bar',
        transform: [
          { type: 'coverage' },
          { type: 'bin', step: 1000, field: 'coverage', as: ['lo', 'hi'] },
        ],
        encoding: { y: 'lo' },
      },
    ]),
  ).toEqual([])
})

// The display's steps run before every mark's, so a field they make is one a
// mark may read, and a bin among them is the one a mark's empty groupby folds
// by.
test("a y the display's steps write is written, and one they unmake is not", () => {
  const binned = [
    { type: 'bin', step: 1000 },
    { type: 'aggregate', ops: [{ op: 'count' }] },
  ]
  expect(
    found([{ mark: 'bar', encoding: { y: 'count' } }], undefined, binned),
  ).toEqual([])
  expect(
    problemsOf(
      [{ mark: 'bar', encoding: { y: 'score' } }],
      undefined,
      binned,
    ).map(problemText),
  ).toEqual([
    'mark 0 encoding.y: reads "score", which no step before it writes; they leave refName, start, end, count',
  ])
  expect(
    found(
      [
        {
          mark: 'bar',
          transform: [{ type: 'aggregate', ops: [{ op: 'count' }] }],
          encoding: { y: 'count' },
        },
      ],
      undefined,
      [{ type: 'bin', step: 1000, as: ['lo', 'hi'] }],
    ),
  ).toEqual([])
})

test("a display pileup bands every mark, so none stands beside another's rows", () => {
  expect(
    found(
      [{ mark: 'bar', encoding: { y: 'score' } }, { mark: 'rect' }],
      undefined,
      [{ type: 'pileup' }],
    ),
  ).toEqual([])
})

test('a step says which of its slots cannot run', () => {
  expect(
    found([
      {
        mark: 'bar',
        encoding: { y: 'sum' },
        transform: [
          { type: 'filter', expr: 'feature.score > 1' },
          { type: 'bin', step: 0 },
          { type: 'aggregate', ops: [{ op: 'sum', as: 'sum' }] },
        ],
      },
    ]),
  ).toEqual([
    'error step-expression mark 0 transform.0.expr',
    'error bin-width mark 0 transform.1.step',
    'error op-field mark 0 transform.2.ops.0.field',
  ])
})

test('a pair slot naming another number of fields says it reads the default', () => {
  expect(
    problemsOf([
      {
        mark: 'rect',
        encoding: {},
        transform: [
          { type: 'bin', step: 10, as: ['lo'] },
          { type: 'pileup', fields: ['s', 'e', 'x'] },
          { type: 'pileup', fields: ['s', ''] },
        ],
      },
    ]).map(p => `${p.rule} ${p.slot}: ${p.message}`),
  ).toEqual([
    'step-pair transform.0.as: a bin reads two field names from as and this names 1, so it reads start and end',
    'step-pair transform.1.fields: a pileup reads two field names from fields and this names 3, so it reads start and end',
    'step-pair transform.2.fields: a pileup reads two field names from fields and this names 1, so it reads start and end',
  ])
})

test('a bin over fields names two, leaves field unread, and a weight on a min or max says it reads none', () => {
  expect(
    problemsOf([
      {
        mark: 'bar',
        encoding: { y: 'identity' },
        transform: [
          { type: 'bin', step: 10, fields: ['start'] },
          { type: 'bin', step: 10, fields: ['from', 'to'], field: 'end' },
          { type: 'bin', step: 10, fields: ['start', 'end'], field: 'start' },
          {
            type: 'aggregate',
            ops: [
              { op: 'mean', field: 'match', weight: 'overlap', as: 'identity' },
              { op: 'max', field: 'match', weight: 'overlap' },
              { op: 'distinct', field: 'sample', weight: 'overlap' },
              { op: 'distinct' },
            ],
          },
        ],
      },
    ]).map(p => `${p.level} ${p.rule} ${p.slot}: ${p.message}`),
  ).toEqual([
    'warning step-pair transform.0.fields: a bin reads two field names from fields and this names 1, so it reads its field alone, start',
    'warning bin-field-and-fields transform.1.field: a bin over fields cuts each interval at the bin edges and reads no field, so end is unread',
    'warning unread-weight transform.3.ops.1.weight: a weight moves no maximum, so the max reads its field alone',
    'warning unread-weight transform.3.ops.2.weight: a weight moves no distinct count, so the distinct reads its field alone',
    'error op-field transform.3.ops.3.field: distinct reads a field and names none',
  ])
})

test('a y reading the overlap a bin over fields writes is written', () => {
  expect(
    found([
      {
        mark: 'bar',
        encoding: { y: 'overlap' },
        transform: [
          { type: 'aggregate', ops: [{ op: 'count' }] },
          { type: 'bin', step: 10, fields: ['start', 'end'] },
        ],
      },
    ]),
  ).toEqual([])
})

test('a jexl: field on a step is pointed at formula, where a dotted path is read', () => {
  const grouped = (field: string) => [
    {
      mark: 'bar',
      encoding: { y: 'count' },
      transform: [
        { type: 'aggregate', groupby: [field], ops: [{ op: 'count' }] },
      ],
    },
  ]
  expect(found(grouped('INFO.DP'))).toEqual([])
  expect(found(grouped('jexl:feature.INFO.DP[0]'))).toEqual([
    'error step-field-expression mark 0 transform.0.groupby.0',
  ])
})

test('every channel reading a field the steps unmade is named, and the facet field is kept', () => {
  const depth = (encoding: Record<string, unknown>) => ({
    mark: 'bar',
    transform: [{ type: 'coverage' }],
    encoding,
  })
  expect(found([depth({ color: 'name' })])).toEqual([
    'warning unwritten-field mark 0 encoding.color.field',
  ])
  expect(
    problemsOf([
      depth({ color: { field: 'name', scale: { type: 'ordinal' } } }),
    ]).map(problemText),
  ).toEqual([
    'mark 0 encoding.color.field: reads "name", which no step before it writes; they leave refName, start, end, coverage',
  ])
  expect(found([depth({ color: 'strand' })], 'strand')).toEqual([])
  expect(found([depth({ color: 'strand' })], undefined, [], 'strand')).toEqual(
    [],
  )
  expect(found([depth({ color: { value: 'red' } })])).toEqual([])
  expect(found([depth({ color: 'jexl:feature.coverage > 3' })])).toEqual([])
  expect(
    found([
      {
        mark: 'text',
        transform: [{ type: 'bin', step: 100 }, { type: 'aggregate' }],
        encoding: {},
      },
    ]),
  ).toEqual(['warning unwritten-field mark 0 encoding.text.field'])
  expect(found([{ ...depth({ x: 'thickStart', row: 'lane' }) }])).toEqual([
    'warning unwritten-field mark 0 encoding.x',
    'warning unwritten-field mark 0 encoding.row',
  ])
  expect(
    found([
      {
        mark: 'point',
        transform: [{ type: 'coverage' }],
        encoding: { shape: 'type', size: { field: 'score' } },
      },
    ]),
  ).toEqual([
    'warning unread-channel mark 0 encoding.size.field',
    'warning unwritten-field mark 0 encoding.shape.field',
  ])
})

test("the display's own steps are checked as a mark's are, under no mark", () => {
  const bar = { mark: 'bar', encoding: { y: 'score' } }
  const problems = problemsOf([bar], undefined, [
    { type: 'filter', expr: "get(feature,'score') > 1" },
    { type: 'bin', step: -5 },
    { type: 'pileup', fields: ['start'] },
    { type: 'aggregate', groupby: ['jexl:feature.x'], ops: [{ op: 'sum' }] },
  ])
  // the display's aggregate unmakes `score` for the mark under it
  expect(problems.map(p => `${p.rule} ${p.mark} ${p.slot}`)).toEqual([
    'step-expression undefined transform.0.expr',
    'bin-width undefined transform.1.step',
    'step-pair undefined transform.2.fields',
    'op-field undefined transform.3.ops.0.field',
    'step-field-expression undefined transform.3.groupby.0',
    'unwritten-y 0 encoding.y',
  ])
  expect(problemText(problems[1]!)).toBe(
    'transform.1.step: a bin is a positive width in bp',
  )
})

test('a mark the caller could not read keeps its index as a gap', () => {
  const packed: MarkSnapshot = {
    mark: 'rect',
    transform: [{ type: 'pileup' }],
  }
  expect(
    markProblems({ marks: [undefined, packed, packed] }).map(
      p => `${p.rule} ${p.mark} ${p.message}`,
    ),
  ).toEqual([
    "two-packings 2 packs rows of its own, as mark 1 does, and the two share row numbers; one pileup in the display's transform packs them together",
  ])
})

test("two packings under a facet are pointed at the facet's transform", () => {
  expect(
    problemsOf([PILEUP, PILEUP], { field: 'HP' })
      .filter(p => p.rule === 'two-packings')
      .map(p => p.message),
  ).toEqual([
    "packs rows of its own, as mark 0 does, and the two share row numbers; one pileup in the facet's transform packs them together per section",
  ])
})

test("a mark packing over the facet's or the display's pileup is two packings", () => {
  expect(found([PILEUP], undefined, [{ type: 'pileup' }])).toEqual([
    'warning two-packings mark 0 transform',
  ])
  expect(
    found([PILEUP], { field: 'HP', transform: [{ type: 'pileup' }] }),
  ).toEqual(['warning two-packings mark 0 transform'])
})

test("a display pileup under a facet packs across every section, and the facet's is the fix", () => {
  expect(
    problemsOf([{ mark: 'rect' }], { field: 'HP' }, [{ type: 'pileup' }]).map(
      problemText,
    ),
  ).toEqual([
    'transform.0: runs before the facet splits the features, so it packs across every section and leaves each section the rows the others fill; the same pileup in facet.transform packs each section on its own',
  ])
  expect(
    found([{ mark: 'rect' }], {
      field: 'HP',
      transform: [{ type: 'pileup' }],
    }),
  ).toEqual([])
})

// The reviewer's case: a shared pileup bands the span, and the coverage bar's
// own step makes features that carry no row, so it stands beside the rows.
test('a mark whose own step unmakes a shared pileup stands beside the rows', () => {
  expect(
    found([COVERAGE, { mark: 'rect' }], undefined, [{ type: 'pileup' }]),
  ).toEqual(['warning value-beside-rows mark 0 encoding.row'])
  expect(
    found(
      [{ mark: 'bar', encoding: { y: 'score' } }, { mark: 'rect' }],
      undefined,
      [{ type: 'pileup' }],
    ),
  ).toEqual([])
})

test("the facet's steps are checked under facet.transform, and what they make a mark may read", () => {
  expect(
    found([{ mark: 'rect' }], {
      field: 'HP',
      transform: [{ type: 'bin', step: -1 }],
    }),
  ).toEqual(['error bin-width mark undefined facet.transform.0.step'])
  expect(
    found([{ mark: 'bar', encoding: { y: 'count' } }], {
      field: 'HP',
      transform: [
        { type: 'bin', step: 1000 },
        { type: 'aggregate', ops: [{ op: 'count' }] },
      ],
    }),
  ).toEqual([])
})

test("a field the display's steps make is one a mark reads", () => {
  expect(
    found([{ mark: 'bar', encoding: { y: 'depth' } }], undefined, [
      { type: 'formula', expr: 'jexl:1', as: 'depth' },
    ]),
  ).toEqual([])
})

test('threshold cuts written high to low are told which way they are read', () => {
  const cuts = (domain: unknown[]) => [
    {
      mark: 'point',
      encoding: {
        y: 'score',
        color: { field: 'pip', scale: { type: 'threshold', domain } },
      },
    },
  ]
  expect(found(cuts([0.1, 0.5]))).toEqual([])
  expect(found(cuts(['0.5', '0.1']))).toEqual([
    'warning threshold-cuts mark 0 encoding.color.scale.domain',
  ])
  expect(found(cuts(['low', 'high']))).toHaveLength(1)
  expect(found(cuts(['0.5', '0.5']))).toEqual([
    'warning threshold-cuts mark 0 encoding.color.scale.domain',
  ])
})

test('a threshold past the cuts the GPU holds is told where the rest paint', () => {
  expect(MAX_THRESHOLD_CUTS).toBe(MAX_COLOR_CUTS)
  const threshold = (n: number) => [
    {
      mark: 'point',
      encoding: {
        y: 'score',
        color: {
          field: 'score',
          scale: {
            type: 'threshold',
            domain: Array.from({ length: n }, (_, i) => String(i)),
          },
        },
      },
    },
  ]
  expect(found(threshold(MAX_THRESHOLD_CUTS))).toEqual([])
  expect(found(threshold(MAX_THRESHOLD_CUTS + 1))).toEqual([
    'warning threshold-cut-count mark 0 encoding.color.scale.domain',
  ])
})

test('a cut that is no number counts toward no cut-count, as it paints no band', () => {
  const colored = (domain: string[]) => [
    {
      mark: 'point',
      encoding: {
        y: 'score',
        color: { field: 'score', scale: { type: 'threshold', domain } },
      },
    },
  ]
  const eight = Array.from({ length: MAX_THRESHOLD_CUTS }, (_, i) => String(i))
  expect(found(colored([...eight, 'x']))).not.toContain(
    'warning threshold-cut-count mark 0 encoding.color.scale.domain',
  )
})

test('a threshold naming no cut is told it paints one color', () => {
  const noCuts = {
    mark: 'point',
    encoding: {
      y: 'score',
      color: { field: 'pip', scale: { type: 'threshold' } },
    },
  }
  expect(found([noCuts])).toEqual([
    'warning threshold-no-cuts mark 0 encoding.color.scale.domain',
  ])
  expect(
    found([
      {
        mark: 'point',
        encoding: {
          y: 'score',
          color: { field: 'pip', scale: { type: 'ordinal' } },
        },
      },
    ]),
  ).toEqual([])
})

test('a threshold range with other than one color per interval is named', () => {
  const colors = (range: string[]) => [
    {
      mark: 'point',
      encoding: {
        y: 'score',
        color: {
          field: 'pip',
          scale: { type: 'threshold', domain: [0.1, 0.5], range },
        },
      },
    },
  ]
  expect(found(colors([]))).toEqual([])
  expect(found(colors(['red', 'orange', 'blue']))).toEqual([])
  expect(found(colors(['red', 'blue']))).toEqual([
    'warning threshold-range mark 0 encoding.color.scale.range',
  ])
  expect(found(colors(['red', 'orange', 'blue', 'green']))).toHaveLength(1)
})

test('names name the domain values of an ordinal color', () => {
  const named = (scale: Record<string, unknown>) => [
    {
      mark: 'bar',
      encoding: { y: 'score', color: { field: 'type', scale } },
    },
  ]
  expect(found(named({ domain: ['a'], names: ['A'] }))).toEqual([])
  expect(found(named({ names: ['A'] }))).toEqual([
    'warning names-domain mark 0 encoding.color.scale.names',
  ])
})

test('unknown with no domain paints every value of an ordinal color', () => {
  const colored = (scale: Record<string, unknown>) => [
    {
      mark: 'bar',
      encoding: { y: 'score', color: { field: 'type', scale } },
    },
  ]
  expect(found(colored({ domain: ['a'], unknown: 'grey' }))).toEqual([])
  expect(found(colored({ unknown: 'grey' }))).toEqual([
    'warning unknown-domain mark 0 encoding.color.scale.unknown',
  ])
  expect(found(colored({ type: 'linear', unknown: 'grey' }))).toEqual([
    'warning unknown-scale mark 0 encoding.color.scale.unknown',
  ])
  expect(found(colored({ domain: ['a'], invalid: 'grey' }))).toEqual([])
  expect(found(colored({ type: 'linear', invalid: 'gold' }))).toEqual([])
  expect(
    found(colored({ type: 'threshold', domain: [1], invalid: 'gold' })),
  ).toEqual([])
  expect(
    found(colored({ type: 'linear', range: ['white', 'red'], invalid: 'red' })),
  ).toEqual(['warning invalid-color mark 0 encoding.color.scale.invalid'])
})

test('invalid on a constant color is named, since no feature lacks its value', () => {
  expect(
    found([
      {
        mark: 'bar',
        encoding: {
          y: 'score',
          color: { value: 'red', scale: { invalid: 'grey' } },
        },
      },
    ]),
  ).toEqual(['warning invalid-scale mark 0 encoding.color.scale.invalid'])
})

test('a legend beside a constant color is unread, as a name beside a field is', () => {
  const colored = (color: Record<string, unknown>) => [
    { mark: 'rect', encoding: { color } },
  ]
  expect(found(colored({ value: 'red', name: 'Active site' }))).toEqual([])
  expect(found(colored({ value: 'red', legend: { title: 'Sites' } }))).toEqual([
    'warning legend-beside-value mark 0 encoding.color.legend',
  ])
  expect(found(colored({ field: 'type', name: 'Type' }))).toEqual([
    'warning name-beside-field mark 0 encoding.color.name',
  ])
})

test("a mark's name with no constant to key is named, under a callback or a display's field", () => {
  const problemsUnder = (
    display: Record<string, unknown> | undefined,
    color: Record<string, unknown>,
  ) => {
    const conf = schema.create({
      displayId: 'd',
      ...(display ? { encoding: { color: display } } : {}),
      marks: [{ mark: 'rect', encoding: { color } }],
    })
    const problems = markProblems(markPlotSettingsOf(conf))
    for (const { rule } of problems) {
      reached.add(rule)
    }
    return problems.map(p => `${p.rule} mark ${p.mark} ${p.slot}`)
  }
  expect(problemsUnder({ value: 'red' }, { name: 'Peaks' })).toEqual([])
  expect(problemsUnder(undefined, { name: 'Peaks' })).toEqual([])
  expect(problemsUnder({ field: 'type' }, { name: 'Peaks' })).toEqual([
    'name-without-constant mark 0 encoding.color.name',
  ])
  expect(
    problemsUnder({ value: 'red', field: 'type' }, { name: 'Peaks' }),
  ).toEqual(['name-without-constant mark 0 encoding.color.name'])
  const underRows = markProblems(
    markPlotSettingsOf(
      schema.create({
        displayId: 'd',
        rows: { field: 'sample' },
        marks: [{ mark: 'rect', encoding: { color: { name: 'Peaks' } } }],
      }),
    ),
  )
  expect(underRows.map(p => `${p.rule} mark ${p.mark} ${p.slot}`)).toEqual([
    'name-without-constant mark 0 encoding.color.name',
  ])
  expect(
    problemsUnder(undefined, {
      value: "jexl:get(feature,'score') > 5 ? 'red' : 'blue'",
      name: 'Peaks',
    }),
  ).toEqual(['name-without-constant mark 0 encoding.color.name'])
})

test('two marks naming one key entry in two colors are named', () => {
  const marks = (second: Record<string, unknown>) => [
    { mark: 'rect', encoding: { color: { value: 'red', name: 'Peaks' } } },
    { mark: 'rect', encoding: { color: second } },
  ]
  expect(found(marks({ value: 'red', name: 'Peaks' }))).toEqual([])
  expect(found(marks({ value: 'blue', name: 'Other' }))).toEqual([])
  expect(found(marks({ value: 'blue', name: 'Peaks' }))).toEqual([
    'warning name-two-colors mark 1 encoding.color.name',
  ])
})

test('a scheme on an ordinal color samples a listed domain, and warns with none', () => {
  const colored = (scale: Record<string, unknown>) => [
    {
      mark: 'bar',
      encoding: { y: 'score', color: { field: 'type', scale } },
    },
  ]
  expect(found(colored({ domain: ['a', 'b'], scheme: 'viridis' }))).toEqual([])
  expect(found(colored({ scheme: 'viridis' }))).toEqual([
    'warning scheme-domain mark 0 encoding.color.scale.scheme',
  ])
  expect(found(colored({ scheme: 'tableau10' }))).toEqual([])
  expect(found(colored({ type: 'linear', scheme: 'okabeito' }))).toEqual([
    'warning categorical-scheme mark 0 encoding.color.scale.scheme',
  ])
})

test("a domain naming a value outside strand's levels warns", () => {
  const colored = (domain: string[]) => [
    {
      mark: 'bar',
      encoding: { y: 'score', color: { field: 'strand', scale: { domain } } },
    },
  ]
  expect(found(colored(['1', '-1']))).toEqual([])
  expect(found(colored(['+', '-']))).toEqual([
    'warning domain-levels mark 0 encoding.color.scale.domain',
  ])
})

test('names name the domain values of a shape, and a constant shape names none', () => {
  const shaped = (shape: unknown) => [
    { mark: 'point', encoding: { y: 'score', shape } },
  ]
  expect(
    found(shaped({ field: 'type', scale: { domain: ['a'], names: ['A'] } })),
  ).toEqual([])
  expect(found(shaped({ field: 'type', scale: { names: ['A'] } }))).toEqual([
    'warning names-domain mark 0 encoding.shape.scale.names',
  ])
  expect(found(shaped({ value: 'diamond', scale: { names: ['A'] } }))).toEqual([
    'warning names-domain mark 0 encoding.shape.scale.names',
  ])
  expect(found(shaped({ value: 'diamond' }))).toEqual([])
})

// A load refuses a color written as the field, which the schema can tell
// from a field; a shape name it cannot, so the rule list names that one.
test('a field spelling a color or a shape is a constant written bare', () => {
  const encoded = (encoding: Record<string, unknown>) => [
    { mark: 'point', encoding: { y: 'score', ...encoding } },
  ]
  for (const color of ['red', 'SteelBlue', '#f00', 'rgb(0,0,255)']) {
    expect(() => found(encoded({ color }))).toThrow(
      `encoding.color: "${color}" is a color, and a bare string is the field`,
    )
  }
  expect(found(encoded({ shape: { field: 'diamond' } }))).toEqual([
    'warning field-spells-constant mark 0 encoding.shape.field',
  ])
  expect(found(encoded({ color: 'type', shape: 'strand' }))).toEqual([])
  expect(
    found(encoded({ color: "jexl:feature.score > 1 ? 'red' : 'blue'" })),
  ).toEqual([])
})

test('a ramp reads its ends, not a domain, and leaves an end open on any mark', () => {
  const ramp = (mark: string, scale: Record<string, unknown>) => [
    {
      mark,
      encoding: {
        ...(mark === 'rect' ? {} : { y: 'score' }),
        color: { field: 'score', scale: { type: 'linear', ...scale } },
      },
    },
  ]
  expect(found(ramp('bar', { domainMin: 0, domainMax: 10 }))).toEqual([])
  expect(found(ramp('bar', { domainMin: 0 }))).toEqual([])
  expect(found(ramp('bar', { domain: ['0', '10'] }))).toEqual([
    'warning ramp-domain mark 0 encoding.color.scale.domain',
  ])
  expect(found(ramp('bar', { range: ['red'] }))).toEqual([
    'warning ramp-range mark 0 encoding.color.scale.range',
  ])
  expect(found(ramp('bar', { domainMin: 10, domainMax: 0 }))).toEqual([
    'warning domain-ends mark 0 encoding.color.scale.domainMax',
  ])
  expect(found(ramp('bar', { domainQuantile: 99 }))).toEqual([
    'warning domain-quantile mark 0 encoding.color.scale.domainQuantile',
  ])
  expect(found(ramp('bar', { type: 'log', domainMin: 0 }))).toEqual([
    'warning log-floor mark 0 encoding.color.scale.domainMin',
  ])
  expect(found(ramp('bar', { type: 'log', domainMin: 1 }))).toEqual([])
  expect(found(ramp('rect', {}))).toEqual([])
  const text = (scale: Record<string, unknown>) => [
    {
      mark: 'text',
      encoding: {
        text: 'name',
        color: { field: 'score', scale: { type: 'linear', ...scale } },
      },
    },
  ]
  expect(found(text({}))).toEqual([])
  expect(found(text({ domainMin: 0, domainMax: 10 }))).toEqual([])
})

test('a step written with an empty as writes its default name', () => {
  expect(
    found([
      {
        mark: 'bar',
        transform: [
          { type: 'coverage' },
          { type: 'formula', expr: 'jexl:feature.coverage * 2', as: '' },
        ],
        encoding: { y: 'value' },
      },
    ]),
  ).toEqual([])
})

test('a facet or rows field the display steps leave unwritten is named', () => {
  const steps = [
    { type: 'bin', step: 100 },
    { type: 'aggregate', ops: [{ op: 'count' }] },
  ]
  const bar = [{ mark: 'bar' }]
  expect(found(bar, 'strand', steps)).toEqual([
    'warning unwritten-field mark undefined facet.field',
  ])
  expect(found(bar, 'start', steps)).toEqual([])
  const computed = 'jexl:feature.count > 5'
  expect(found(bar, computed, steps)).toEqual([])
  expect(found(bar, undefined, steps, computed)).toEqual([])
  expect(found(bar, undefined, steps, 'strand')).toEqual([
    'warning unwritten-field mark undefined rows.field',
  ])
  // with no facet field, facet.transform runs before the rows split
  expect(found(bar, { transform: steps }, [], 'strand')).toEqual([
    'warning unwritten-field mark undefined rows.field',
  ])
  const grouped = [
    steps[0],
    { type: 'aggregate', groupby: ['strand'], ops: [{ op: 'count' }] },
  ]
  expect(found(bar, { transform: grouped }, [], 'strand')).toEqual([])
  expect(
    found([{ mark: 'bar', encoding: { y: 'score' } }], 'strand', []),
  ).toEqual([])
})

test("the y scale and a width read their ends by the color ramp's one rule", () => {
  const bar = [{ mark: 'bar', encoding: { y: 'score' } }]
  const y = (ends: Record<string, number>) =>
    found(bar, undefined, undefined, undefined, ends)
  expect(y({ domainMin: 0, domainMax: 10 })).toEqual([])
  expect(y({ domainMin: 10, domainMax: 0 })).toEqual([
    'warning domain-ends mark undefined encoding.y.scale.domainMax',
  ])
  expect(y({ fenceQuantile: 99 })).toEqual([
    'warning domain-quantile mark undefined encoding.y.scale.fenceQuantile',
  ])
  expect(
    found(bar, undefined, undefined, undefined, {
      type: 'log',
      domainMin: 0,
    }),
  ).toEqual(['warning log-floor mark undefined encoding.y.scale.domainMin'])
  expect(
    found([
      {
        mark: 'link',
        encoding: {
          strokeWidth: {
            field: 'score',
            scale: { domainMin: 9, domainMax: 1 },
          },
        },
      },
    ]),
  ).toEqual(['warning domain-ends mark 0 encoding.strokeWidth.scale.domainMax'])
})

// A written range used to make an unset scale linear, so emptying it in the
// editor flipped the key to categorical with no message.
test('a range under an unset scale is categorical, whatever it lists', () => {
  const marks = [
    {
      mark: 'bar',
      encoding: {
        y: 'score',
        color: {
          field: 'svtype',
          scale: { range: ['white', 'red'], domain: ['0'] },
        },
      },
    },
  ]
  expect(found(marks)).toEqual([])
})

test('a zoom range that admits no zoom never draws', () => {
  expect(
    problemsOf([
      {
        mark: 'bar',
        encoding: { y: 'score' },
        minBpPerPx: 100,
        maxBpPerPx: 20,
      },
    ]),
  ).toEqual([
    {
      rule: 'empty-zoom-range',
      level: 'error',
      mark: 0,
      slot: 'minBpPerPx',
      message: 'never draws: minBpPerPx 100 is not below maxBpPerPx 20',
    },
  ])
})

test('rows beside a facet on a feature field is named as drawing alone', () => {
  const BAR = { mark: 'bar', encoding: { y: 'score' } }
  expect(found([BAR], undefined, undefined, 'source')).toEqual([])
  expect(
    problemsOf([BAR], 'tissue', undefined, 'source').map(problemText),
  ).toEqual([
    'rows.field: facet splits the features into a labelled section per value and rows one row per value; a facet bands the rows only on a row attribute, the group rows.groups writes or a samplesTsvLocation column, so this one draws alone',
  ])
  expect(found([BAR], 'source', undefined, 'source')).toEqual([])
})

const COUNT = [
  { type: 'bin', step: 1000 },
  { type: 'aggregate', ops: [{ op: 'count' }] },
]

test('a step reading a field the steps before it unmade is named', () => {
  const after = (...steps: object[]) =>
    found([{ mark: 'rect', transform: [...COUNT, ...steps] }])
  const mean = (field: string) => ({
    type: 'window',
    ops: [{ op: 'mean', field }],
  })
  const [problem] = problemsOf([
    { mark: 'line', transform: [...COUNT, mean('score')] },
  ])
  expect(problemText(problem!)).toBe(
    'mark 0 transform.2.ops.0.field: reads "score", which no step before it writes; they leave refName, start, end, count',
  )
  expect(after(mean('count'))).toEqual([])
  expect(
    after({ type: 'aggregate', groupby: ['strand'], ops: [{ weight: 'dp' }] }),
  ).toEqual([
    'warning unwritten-field mark 0 transform.2.groupby.0',
    'warning unwritten-field mark 0 transform.2.ops.0.weight',
  ])
  expect(after({ type: 'flatten' })).toEqual([
    'warning unwritten-field mark 0 transform.2.field',
  ])
  expect(after({ type: 'bin', step: 5, field: 'score' })).toEqual([
    'warning unwritten-field mark 0 transform.2.field',
  ])
})

test('a step reading what an earlier list left, or what cannot be known, is not', () => {
  const window = (field: string) => ({
    type: 'window',
    ops: [{ op: 'mean', field }],
  })
  const quiet = (...transform: object[]) => {
    expect(found([{ mark: 'rect', transform }])).toEqual([])
  }
  quiet({ type: 'bin', step: 5 }, window('INFO.AF'))
  quiet(...COUNT, { type: 'bin', step: 5 }, { type: 'pileup' })
  quiet(...COUNT, { type: 'formula', expr: 'jexl:2', as: 'v' }, window('v'))
  quiet(...COUNT, { type: 'filter', expr: 'jexl:feature.score > 2' })
  quiet(...COUNT, { type: 'window', ops: [{ op: 'count', field: 'score' }] })
  quiet(
    { type: 'aggregate', groupby: ['INFO.AF'], ops: [{}] },
    window('INFO.AF'),
  )
  quiet({ type: 'aggregate', groupby: ['INFO'], ops: [{}] }, window('INFO.AF'))
  quiet({ type: 'mate' }, window('mate.start'))
  quiet(
    ...COUNT,
    { type: 'formula', expr: 'jexl:[{ a: feature.count }]', as: 'parts' },
    { type: 'flatten', field: 'parts' },
    window('a'),
  )
  expect(
    found([{ mark: 'rect', transform: [window('sample')] }], 'sample', COUNT),
  ).toEqual(['warning unwritten-field mark undefined facet.field'])
  expect(
    found(
      [{ mark: 'rect', transform: [...COUNT, window('sample')] }],
      'sample',
    ),
  ).toEqual([])
  expect(
    found([{ mark: 'rect', transform: [window('score')] }], undefined, COUNT),
  ).toEqual(['warning unwritten-field mark 0 transform.0.ops.0.field'])
})

test("a mark whose steps unmade the display color's field is told to name its own", () => {
  const under = (color: object, mark: object, split = {}) =>
    markProblems({
      marks: [{ mark: 'rect' }, mark] as MarkSnapshot[],
      color,
      ...split,
    }).map(p => `${p.rule} ${p.mark} ${p.slot}`)
  const binned = { mark: 'bar', transform: COUNT }
  const strand = { field: 'strand' }
  expect(under(strand, binned)).toEqual(['unwritten-field 1 encoding.color'])
  expect(
    under(strand, { ...binned, encoding: { color: { value: 'grey' } } }),
  ).toEqual([])
  expect(under(strand, binned, { rows: strand })).toEqual([])
  expect(under({ value: 'red' }, binned)).toEqual([])
  expect(under({ ...strand, scale: { type: 'identity' } }, binned)).toEqual([])
})

test('a filter or formula of an empty expression cannot run', () => {
  for (const type of ['filter', 'formula']) {
    for (const expr of ['jexl:', 'jexl: ']) {
      expect(found([{ mark: 'rect', transform: [{ type, expr }] }])).toEqual([
        'error step-expression mark 0 transform.0.expr',
      ])
    }
  }
})

test('a scale naming no field maps nothing, unless it paints features their own colors', () => {
  const mark = (encoding: object) =>
    found([{ mark: 'link', encoding }]).map(p => p.replace('mark 0 ', ''))
  expect(mark({ color: { scale: { type: 'linear' } } })).toEqual([
    'warning scale-no-field encoding.color.scale.type',
  ])
  expect(mark({ strokeWidth: { scale: { type: 'log' } } })).toEqual([
    'warning scale-no-field encoding.strokeWidth.scale.type',
  ])
  expect(
    found([
      {
        mark: 'point',
        encoding: { y: 'score', shape: { scale: { range: ['diamond'] } } },
      },
    ]),
  ).toEqual(['warning scale-no-field mark 0 encoding.shape.scale.range'])
  expect(mark({ color: { scale: { type: 'identity' } } })).toEqual([])
  expect(mark({ color: { value: 'red', scale: { type: 'linear' } } })).toEqual(
    [],
  )
})

test('a width range is two px numbers', () => {
  const range = (px: unknown[]) =>
    found([
      {
        mark: 'link',
        encoding: { strokeWidth: { field: 'score', scale: { range: px } } },
      },
    ])
  for (const px of [[8], [1, 4, 8], ['thin', 'thick']]) {
    expect(range(px)).toEqual([
      'warning width-range mark 0 encoding.strokeWidth.scale.range',
    ])
  }
  expect(range([1, 8])).toEqual([])
  expect(range([8, 1])).toEqual([])
})

test("the display's color is checked once, as the display's", () => {
  const problems = markProblems({
    marks: [{ mark: 'rect' }, { mark: 'rect' }] as MarkSnapshot[],
    color: { field: 'red' },
  })
  expect(problems.map(p => [p.rule, p.mark, p.slot])).toEqual([
    ['field-spells-constant', undefined, 'encoding.color.field'],
  ])
})

test('rows beside a facet on a row attribute band the rows and raise nothing', () => {
  const plot = {
    marks: [{ mark: 'bar', encoding: { y: 'score' } }] as MarkSnapshot[],
    facet: { field: 'group' },
    rows: { field: 'source' },
  }
  expect(
    markProblems({ ...plot, rowAttributes: ['group'] }).map(p => p.rule),
  ).toEqual([])
  expect(markProblems(plot).map(p => p.rule)).toContain('rows-beside-facet')
})

test("a pileup under rows is told its packed rows share their value's row", () => {
  const BAR = { mark: 'bar', encoding: { y: 'score' } }
  expect(
    found(
      [BAR, PILEUP, { mark: 'rect', encoding: { row: 'lane' } }],
      { transform: [{ type: 'pileup' }] },
      [{ type: 'pileup' }],
      'source',
    ),
  ).toEqual([
    'warning packing-under-rows mark undefined transform.0',
    'warning packing-under-rows mark undefined facet.transform.0',
    'warning packing-under-rows mark 1 transform.0',
    'warning packing-under-rows mark 2 encoding.row',
    'warning two-packings mark 1 transform',
  ])
  expect(found([BAR, PILEUP], 'HP', undefined, 'source')).toContain(
    'warning rows-beside-facet mark undefined rows.field',
  )
  expect(found([BAR, PILEUP], 'HP', undefined, 'source')).not.toContain(
    'warning packing-under-rows mark 1 transform.0',
  )
})

test("a shape's labels over a field with an order of its own name that order", () => {
  expect(
    found([
      {
        mark: 'point',
        encoding: {
          y: 'score',
          shape: { field: 'strand', scale: { names: ['Fwd', 'Rev', 'None'] } },
        },
      },
    ]),
  ).toEqual([])
})

test('a field spelling a color in any CSS syntax is a constant written bare', () => {
  for (const color of [
    'hwb(0 0% 0%)',
    'oklch(0.6 0.2 30)',
    'lab(50% 40 59)',
    'color(srgb 1 0 0)',
  ]) {
    expect(() =>
      found([{ mark: 'bar', encoding: { y: 'score', color } }]),
    ).toThrow('is a color, and a bare string is the field')
  }
})

test('a slot written at its default reads as unwritten, as the display sees it', () => {
  const written = {
    mark: { type: 'rect', height: { band: 1 } },
    encoding: {
      y: '',
      x: 'start',
      x2: 'end',
      text: 'name',
      shape: {},
      size: {},
    },
  }
  expect(markProblems({ marks: [written as MarkSnapshot] })).toEqual([])
  expect(found([written])).toEqual([])
})

test('breaks and labels take the numbers a domain takes', () => {
  expect(
    found([
      {
        mark: 'point',
        encoding: {
          y: 'score',
          color: {
            field: 'strand',
            scale: { names: [1, 2] },
            legend: { values: [1, -1] },
          },
          shape: { field: 'strand', legend: { values: [1, -1] } },
        },
      },
    ]),
  ).toEqual([])
})

test('a filter entry writing equal beside oneOf is redundant or empty', () => {
  const conf = schema.create({
    displayId: 'd',
    filter: [
      { field: 'type', equal: 'gene', oneOf: ['gene', 'mRNA'] },
      { field: 'type', oneOf: ['gene'] },
    ],
    rows: {
      field: 'sample',
      filter: [{ field: 'pop', equal: 'EUR', oneOf: ['AFR'] }],
    },
  })
  const problems = markProblems(markPlotSettingsOf(conf))
  for (const { rule } of problems) {
    reached.add(rule)
  }
  expect(problems.map(p => `${p.rule} ${p.slot}: ${p.message}`)).toEqual([
    'equal-and-oneof filter.0: equal "gene" and a oneOf listing it must both pass, so the oneOf adds nothing; write equal alone',
    'equal-and-oneof rows.filter.0: equal "EUR" and a oneOf not listing it must both pass, so no value does; write one of them',
  ])
})

test('every rule of the list is reached by a case above', () => {
  expect([...reached].sort()).toEqual(Object.keys(MARK_RULES).sort())
})
