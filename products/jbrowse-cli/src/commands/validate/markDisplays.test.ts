/**
 * @jest-environment node
 */
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

import { isRecord } from '../../isRecord.ts'
import { configManifest } from './configManifest.generated.ts'
import { liftToSnapshot } from './liftConfig.ts'
import { MARK_RULES } from './markRules/markProblems.ts'
import { validateConfig } from './validateConfig.ts'

const REPO_ROOT = path.resolve(__dirname, '../../../../..')

function configOf(
  marks: unknown[],
  display: Record<string, unknown> = {},
  adapter: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    assemblies: [
      {
        name: 'hg38',
        sequence: {
          type: 'ReferenceSequenceTrack',
          trackId: 'hg38-ref',
          adapter: { type: 'BgzipFastaAdapter', uri: 'hg38.fa.gz' },
        },
      },
    ],
    tracks: [
      {
        type: 'FeatureTrack',
        trackId: 'scores',
        assemblyNames: ['hg38'],
        adapter: {
          type: 'BedTabixAdapter',
          uri: 'scores.bed.gz',
          ...adapter,
        },
        displays: [{ type: 'LinearMarkDisplay', marks, ...display }],
      },
    ],
  }
}

const reached = new Set<string>()

function problemsOf(config: unknown) {
  const { problems } = validateConfig(config)
  for (const { rule } of problems) {
    if (rule) {
      reached.add(rule)
    }
  }
  return problems
}

function found(marks: unknown[], display?: Record<string, unknown>) {
  return problemsOf(configOf(marks, display)).map(
    p => `${p.level} ${p.rule} ${p.where}`,
  )
}

const DISPLAY = 'tracks[0].displays[0]'
const COVERAGE = {
  mark: 'bar',
  transform: [{ type: 'coverage' }],
  encoding: { y: 'coverage' },
}
const PILEUP = { mark: 'rect', transform: [{ type: 'pileup' }] }

describe('a marks list in a config file', () => {
  it('passes the guide examples', () => {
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

  it('reports a bar or point naming no y once, unless a step writes one', () => {
    expect(
      problemsOf(
        configOf([
          { mark: 'bar' },
          { mark: 'point', encoding: { x: 'start' } },
        ]),
      ),
    ).toEqual(
      [0, 1].map(mark => ({
        level: 'error',
        where: `${DISPLAY}.marks[${mark}].encoding.y`,
        rule: 'mark-without-value',
        message: `a ${mark === 0 ? 'bar' : 'point'} stands at a value, and names no y field while no step before it writes one — a coverage, or an aggregate with one op — so it draws nothing`,
      })),
    )
    expect(found([{ mark: 'bar', transform: [{ type: 'coverage' }] }])).toEqual(
      [],
    )
    expect(found([{ mark: 'point', encoding: { y: '' } }])).toEqual([
      `error mark-without-value ${DISPLAY}.marks[0].encoding.y`,
    ])
    expect(found([{ mark: 'rect' }])).toEqual([])
  })

  it('reports the rules of the other marks beside a requirement failure', () => {
    expect(
      found([
        { mark: 'bar' },
        {
          mark: 'bar',
          encoding: { y: 'score' },
          minBpPerPx: 100,
          maxBpPerPx: 20,
        },
      ]),
    ).toEqual([
      `error mark-without-value ${DISPLAY}.marks[0].encoding.y`,
      `error empty-zoom-range ${DISPLAY}.marks[1].minBpPerPx`,
    ])
  })

  it('warns on a channel the mark does not read', () => {
    expect(found([{ mark: 'rect', encoding: { y: 'score' } }])).toEqual([
      `warning unread-channel ${DISPLAY}.marks[0].encoding.y`,
    ])
    expect(
      found([
        {
          mark: 'bar',
          encoding: { y: 'score', shape: { value: 'triangle-down' } },
        },
      ]),
    ).toEqual([`warning unread-channel ${DISPLAY}.marks[0].encoding.shape`])
    expect(found([{ mark: 'rect', encoding: { size: 8 } }])).toEqual([
      `warning unread-size ${DISPLAY}.marks[0].encoding.size`,
    ])
    expect(found([{ mark: { type: 'rect', interpolate: 'linear' } }])).toEqual([
      `warning unread-mark-member ${DISPLAY}.marks[0].mark.interpolate`,
    ])
    expect(found([{ mark: { type: 'rect', gapBp: 5000 } }])).toEqual([
      `warning unread-mark-member ${DISPLAY}.marks[0].mark.gapBp`,
    ])
    expect(found([{ mark: { type: 'link', interpolate: 'step' } }])).toEqual([
      `warning mark-interpolate ${DISPLAY}.marks[0].mark.interpolate`,
    ])
    expect(found([{ mark: { type: 'link', bandPosition: 5 } }])).toEqual([
      `warning band-position ${DISPLAY}.marks[0].mark.bandPosition`,
    ])
    expect(
      found([
        {
          mark: 'line',
          encoding: { y: 'mean_score' },
          transform: [
            {
              type: 'window',
              frame: [5, -5],
              ops: [{ op: 'mean', field: 'score' }],
            },
          ],
        },
      ]),
    ).toEqual([`warning window-frame ${DISPLAY}.marks[0].transform[0].frame`])
    expect(
      found([
        {
          mark: { type: 'bar', height: { band: 0.8 } },
          encoding: { y: 'score' },
        },
      ]),
    ).toEqual([`warning unread-mark-member ${DISPLAY}.marks[0].mark.height`])
    expect(found([{ mark: { type: 'rect', height: { band: 0.8 } } }])).toEqual(
      [],
    )
    expect(
      found([
        {
          mark: { type: 'line', interpolate: 'linear' },
          encoding: { y: 'score' },
        },
      ]),
    ).toEqual([])
    expect(
      found([
        {
          mark: { type: 'link', interpolate: 'arc' },
          encoding: {
            x2: { refName: 'mate.refName', pos: 'mate.start' },
            strokeWidth: 3,
          },
        },
      ]),
    ).toEqual([])
  })

  it('tells a valued mark beside a packed span it stands in the first row, unless they never draw together or a facet bands them', () => {
    expect(problemsOf(configOf([COVERAGE, PILEUP]))).toEqual([
      {
        level: 'warning',
        where: `${DISPLAY}.marks[0].encoding.row`,
        rule: 'value-beside-rows',
        message:
          'stands in the first of the rows mark 1 bands the plot into, its axis repeated per row',
      },
    ])
    expect(
      found([
        { ...COVERAGE, minBpPerPx: 20 },
        { ...PILEUP, maxBpPerPx: 20 },
      ]),
    ).toEqual([])
    expect(found([COVERAGE, PILEUP], { facet: 'HP' })).toEqual([])
    expect(found([COVERAGE, PILEUP], { facet: { field: 'HP' } })).toEqual([])
    expect(found([COVERAGE, PILEUP], { facet: { sort: ['1'] } })).toEqual([
      `warning value-beside-rows ${DISPLAY}.marks[0].encoding.row`,
    ])
  })

  it('points two marks packing rows of their own at one shared pileup', () => {
    const filtered = (expr: string) => ({
      mark: 'rect',
      transform: [{ type: 'filter', expr }, { type: 'pileup' }],
    })
    expect(found([filtered('jexl:a'), filtered('jexl:b')])).toEqual([
      `warning two-packings ${DISPLAY}.marks[1].transform`,
    ])
    expect(
      found([PILEUP], { facet: 'HP', transform: [{ type: 'pileup' }] }),
    ).toEqual([
      `warning cross-section-packing ${DISPLAY}.transform[0]`,
      `warning two-packings ${DISPLAY}.marks[0].transform`,
    ])
  })

  it('says rows beside a facet is not drawn yet, and a pileup under rows shares its row', () => {
    const BAR = { mark: 'bar', encoding: { y: 'score' } }
    expect(found([BAR], { rows: 'source' })).toEqual([])
    expect(found([BAR], { rows: 'source', facet: 'tissue' })).toEqual([
      `warning rows-beside-facet ${DISPLAY}.rows.field`,
    ])
    expect(found([BAR], { rows: 'source', facet: 'source' })).toEqual([])
    expect(
      problemsOf(
        configOf(
          [BAR],
          { rows: 'source', facet: 'tissue' },
          { samplesTsvLocation: { uri: 'samples.tsv' } },
        ),
      ),
    ).toEqual([])
    expect(found([BAR, PILEUP], { rows: { field: 'source' } })).toEqual([
      `warning packing-under-rows ${DISPLAY}.marks[1].transform[0]`,
    ])
  })

  it('checks a multi-row display with no rows written against the type rows it draws', () => {
    const multiRow = { type: 'LinearMultiRowFeatureDisplay' }
    expect(found([PILEUP], multiRow)).toEqual([
      `warning packing-under-rows ${DISPLAY}.marks[0].transform[0]`,
    ])
    expect(found([PILEUP], { ...multiRow, rows: '' })).toEqual([])
  })

  it('names the fields the steps leave where y reads another', () => {
    expect(
      problemsOf(
        configOf([
          {
            mark: 'bar',
            transform: [{ type: 'bin', step: 1000 }, { type: 'aggregate' }],
            encoding: { y: 'score' },
          },
        ]),
      ),
    ).toEqual([
      {
        level: 'error',
        where: `${DISPLAY}.marks[0].encoding.y`,
        rule: 'unwritten-y',
        message:
          'reads "score", which no step before it writes; they leave refName, start, end',
      },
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
  })

  it('names a color, shape, text or row field the steps leave out', () => {
    expect(found([{ ...COVERAGE, encoding: { color: 'name' } }])).toEqual([
      `warning unwritten-field ${DISPLAY}.marks[0].encoding.color.field`,
    ])
  })

  it('reads a step output by the name the step writes it to', () => {
    const depth = (as: unknown) => [
      {
        mark: 'bar',
        transform: [{ type: 'coverage', as }],
        encoding: { y: 'depth' },
      },
    ]
    expect(found(depth('depth'))).toEqual([])
    expect(found(depth('reads'))).toEqual([
      `error unwritten-y ${DISPLAY}.marks[0].encoding.y`,
    ])
  })

  it('says a pair slot naming another number of fields reads its default', () => {
    expect(
      found([
        {
          mark: 'rect',
          transform: [{ type: 'bin', step: 10, as: ['lo'] }],
        },
      ]),
    ).toEqual([`warning step-pair ${DISPLAY}.marks[0].transform[0].as`])
  })

  it('says which slot of a step cannot run', () => {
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
      `error step-expression ${DISPLAY}.marks[0].transform[0].expr`,
      `error bin-width ${DISPLAY}.marks[0].transform[1].step`,
      `error op-field ${DISPLAY}.marks[0].transform[2].ops[0].field`,
    ])
  })

  it('says a bin over fields leaves its field unread, and a weight moves no max', () => {
    expect(
      found([
        {
          mark: 'bar',
          encoding: { y: 'top' },
          transform: [
            { type: 'bin', step: 10, field: 'end', fields: ['start', 'end'] },
            {
              type: 'aggregate',
              ops: [
                { op: 'max', field: 'score', weight: 'overlap', as: 'top' },
              ],
            },
          ],
        },
      ]),
    ).toEqual([
      `warning bin-field-and-fields ${DISPLAY}.marks[0].transform[0].field`,
      `warning unread-weight ${DISPLAY}.marks[0].transform[1].ops[0].weight`,
    ])
  })

  it("checks the display's own steps, at the display's path", () => {
    const bar = { mark: 'bar', encoding: { y: 'score' } }
    expect(
      found([bar], {
        transform: [
          { type: 'filter', expr: "get(feature,'score') > 1" },
          { type: 'bin', step: -5 },
        ],
      }),
    ).toEqual([
      `error step-expression ${DISPLAY}.transform[0].expr`,
      `error bin-width ${DISPLAY}.transform[1].step`,
    ])
    expect(
      found([bar], {
        transform: [
          { type: 'formula', expr: 'jexl:1', as: 'score' },
          {
            type: 'aggregate',
            ops: [{ op: 'sum', field: 'jexl:feature.score' }],
          },
        ],
      }),
    ).toEqual([`error undefined ${DISPLAY}.transform[1].ops[0].field`])
  })

  it("checks a display's own steps when its marks come from displayDefaults", () => {
    const config = configOf([])
    const [track] = config.tracks as Record<string, unknown>[]
    track!.displayDefaults = {
      marks: [{ mark: 'bar', encoding: { y: 'score' } }],
    }
    track!.displays = [
      {
        type: 'LinearMarkDisplay',
        transform: [{ type: 'filter', expr: "get(feature,'score') > 1" }],
      },
    ]
    expect(
      problemsOf(config).map(p => `${p.level} ${p.rule} ${p.where}`),
    ).toEqual([`error step-expression ${DISPLAY}.transform[0].expr`])
  })

  it("reports an unknown key on one mark beside its siblings' problems", () => {
    const bar = { mark: 'bar', encoding: { y: 'score' } }
    const problems = problemsOf(
      configOf([{ ...bar, colour: 'red' }, PILEUP, PILEUP]),
    )
    expect(problems.map(p => `${p.level} ${p.rule} ${p.where}`)).toEqual([
      `error undefined ${DISPLAY}.marks[0].colour`,
      `warning two-packings ${DISPLAY}.marks[2].transform`,
    ])
    expect(problems[0]!.message).toMatch(/^unknown slot "colour" — Mark takes /)
    expect(problems[1]!.message).toMatch(
      /^packs rows of its own, as mark 1 does/,
    )
  })

  it("reports an unknown key on one display step beside the others' problems", () => {
    expect(
      found([{ mark: 'bar', encoding: { y: 'score' } }], {
        transform: [
          { type: 'filter', expr: 'jexl:1', step: 5 },
          { type: 'bin', step: -5 },
        ],
      }),
    ).toEqual([
      `error undefined ${DISPLAY}.transform[0].step`,
      `error bin-width ${DISPLAY}.transform[1].step`,
    ])
  })

  it("takes Vega-Lite's mark and shape keys, and refuses a key the schema does not declare", () => {
    const messages = (marks: unknown[]) =>
      problemsOf(configOf(marks)).map(p => `${p.where}: ${p.message}`)
    const point = (encoding: Record<string, unknown>) => [
      { mark: 'point', encoding: { y: 'score', ...encoding } },
    ]
    expect(messages(point({ shape: { field: 'strand' } }))).toEqual([])
    expect(messages(point({ glyph: { field: 'strand' } }))).toEqual([
      expect.stringMatching(
        /encoding\.glyph: unknown slot "glyph" — MarkEncoding takes /,
      ),
    ])
    expect(
      messages(point({ color: { field: 'strand', palette: ['red'] } })),
    ).toEqual([
      expect.stringMatching(
        /encoding\.color\.palette: unknown slot "palette" — MarkColor takes value, name, field, /,
      ),
    ])
  })

  it('reports a mark that is not an object as that alone', () => {
    expect(
      found([null, 'bar', { mark: 'bar', encoding: { y: 'score' } }]),
    ).toEqual([
      `error undefined ${DISPLAY}.marks[0]`,
      `error undefined ${DISPLAY}.marks[1]`,
    ])
  })

  it('points a jexl: field on a step at formula', () => {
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
      `error step-field-expression ${DISPLAY}.marks[0].transform[0].groupby[0]`,
    ])
  })

  it('reads threshold cuts written as numbers or as strings, and the ends of a ramp', () => {
    const colored = (mark: string, color: Record<string, unknown>) => [
      {
        mark,
        encoding: { ...(mark === 'rect' ? {} : { y: 'score' }), color },
      },
    ]
    const cuts = (domain: unknown[]) =>
      found(
        colored('point', {
          field: 'pip',
          scale: { type: 'threshold', domain },
        }),
      )
    const domain = `${DISPLAY}.marks[0].encoding.color.scale.domain`
    expect(cuts([0.1, 0.5])).toEqual([])
    expect(cuts(['0.1', '0.5'])).toEqual([])
    expect(cuts([0.5, 0.1])).toEqual([`warning threshold-cuts ${domain}`])
    expect(cuts(['low', 'high'])).toEqual([`warning threshold-cuts ${domain}`])
    expect(cuts(Array.from({ length: 9 }, (_, i) => i))).toEqual([
      `warning threshold-cut-count ${domain}`,
    ])
    expect(
      found(
        colored('point', {
          field: 'pip',
          scale: {
            type: 'threshold',
            domain: [0.1, 0.5],
            range: ['red', 'blue'],
          },
        }),
      ),
    ).toEqual([
      `warning threshold-range ${DISPLAY}.marks[0].encoding.color.scale.range`,
    ])
    const rampScale = { type: 'linear', range: ['white', 'red'] }
    const ramp = { field: 'score', scale: rampScale }
    const rampWith = (scale: Record<string, unknown>) => ({
      field: 'score',
      scale: { ...rampScale, ...scale },
    })
    const color = `${DISPLAY}.marks[0].encoding.color.scale`
    expect(
      found(colored('bar', rampWith({ domainMin: 0, domainMax: 10 }))),
    ).toEqual([])
    expect(found(colored('bar', rampWith({ domainMin: 0 })))).toEqual([])
    expect(found(colored('bar', rampWith({ domain: [0, 10] })))).toEqual([
      `warning ramp-domain ${domain}`,
    ])
    expect(found(colored('bar', rampWith({ range: ['red'] })))).toEqual([
      `warning ramp-range ${color}.range`,
    ])
    expect(
      found(colored('bar', rampWith({ domainMin: 10, domainMax: 0 }))),
    ).toEqual([`warning domain-ends ${color}.domainMax`])
    expect(
      found(colored('bar', { field: 'strand', scale: { domain: ['+', '-'] } })),
    ).toEqual([`warning domain-levels ${domain}`])
    expect(found(colored('bar', rampWith({ domainQuantile: 99 })))).toEqual([
      `warning domain-quantile ${color}.domainQuantile`,
    ])
    expect(
      found(colored('bar', rampWith({ type: 'log', domainMin: 0 }))),
    ).toEqual([`warning log-floor ${color}.domainMin`])
    expect(found(colored('rect', ramp))).toEqual([])
    expect(
      found([{ mark: 'text', encoding: { text: 'name', color: ramp } }]),
    ).toEqual([])
    expect(
      found(
        colored('bar', {
          field: 'type',
          scale: { domain: ['a'], names: ['A'] },
        }),
      ),
    ).toEqual([])
    expect(
      found(colored('bar', { field: 'type', scale: { names: ['A'] } })),
    ).toEqual([`warning names-domain ${color}.names`])
    expect(
      found(colored('bar', { field: 'type', scale: { unknown: 'grey' } })),
    ).toEqual([`warning unknown-domain ${color}.unknown`])
    expect(
      found(colored('bar', { field: 'type', scale: { scheme: 'viridis' } })),
    ).toEqual([`warning scheme-domain ${color}.scheme`])
    expect(
      found(colored('bar', { field: 'type', scale: { scheme: 'tableau10' } })),
    ).toEqual([])
    expect(
      found(
        colored('bar', {
          field: 'score',
          scale: { type: 'linear', scheme: 'category10' },
        }),
      ),
    ).toEqual([`warning categorical-scheme ${color}.scheme`])
    expect(
      found(
        colored('bar', {
          field: 'type',
          scale: { type: 'linear', unknown: 'grey' },
        }),
      ),
    ).toEqual([`warning unknown-scale ${color}.unknown`])
    expect(
      found(
        colored('bar', {
          field: 'type',
          scale: { type: 'linear', invalid: 'gold' },
        }),
      ),
    ).toEqual([])
    expect(
      found(colored('bar', { value: 'red', scale: { invalid: 'grey' } })),
    ).toEqual([`warning invalid-scale ${color}.invalid`])
    expect(
      found(
        colored('bar', {
          field: 'type',
          scale: { type: 'threshold', domain: ['1'], invalid: 'grey' },
        }),
      ),
    ).toEqual([`warning invalid-color ${color}.invalid`])
    expect(found(colored('rect', { value: 'red' }))).toEqual([])
    expect(
      found([{ mark: 'rect', encoding: { color: { value: 'red' } } }]),
    ).toEqual([])
  })

  it('reports a zoom range that admits no zoom', () => {
    expect(
      found([
        {
          mark: 'bar',
          encoding: { y: 'score' },
          minBpPerPx: 100,
          maxBpPerPx: 20,
        },
      ]),
    ).toEqual([`error empty-zoom-range ${DISPLAY}.marks[0].minBpPerPx`])
  })

  it('leaves a list whose keys or types are wrong to the schema', () => {
    const problems = problemsOf(
      configOf([
        { mark: 'rect', encoding: { y: 'score' }, transform: 'pileup' },
      ]),
    )
    expect(problems.map(p => p.where)).toEqual([
      `${DISPLAY}.marks[0].transform`,
    ])
  })

  it('warns on a threshold naming no cut', () => {
    expect(
      found([
        {
          mark: 'bar',
          encoding: {
            y: 'score',
            color: { field: 'score', scale: { type: 'threshold' } },
          },
        },
      ]),
    ).toEqual([
      `warning threshold-no-cuts ${DISPLAY}.marks[0].encoding.color.scale.domain`,
    ])
  })

  it('checks the marks of a display built on the mark display', () => {
    const config = configOf([
      {
        mark: 'point',
        encoding: {
          y: 'score',
          color: { field: 'r2', scale: { type: 'threshold' } },
        },
      },
    ])
    const track = (config.tracks as Record<string, unknown>[])[0]!
    Object.assign(track, {
      type: 'GWASTrack',
      adapter: { type: 'GWASAdapter', uri: 'gwas.bed.gz' },
      displays: [
        {
          ...(track.displays as Record<string, unknown>[])[0],
          type: 'LinearManhattanDisplay',
        },
      ],
    })
    expect(problemsOf(config).map(p => `${p.rule} ${p.where}`)).toEqual([
      `threshold-no-cuts ${DISPLAY}.marks[0].encoding.color.scale.domain`,
    ])
  })

  it('refuses a color written as a field, as the display does', () => {
    expect(
      found([{ mark: 'bar', encoding: { y: 'score', color: 'steelblue' } }]),
    ).toEqual([`error undefined ${DISPLAY}.marks[0].encoding.color`])
  })

  it('warns on a shape written as a field', () => {
    expect(
      found([{ mark: 'point', encoding: { y: 'score', shape: 'circle' } }]),
    ).toEqual([
      `warning field-spells-constant ${DISPLAY}.marks[0].encoding.shape.field`,
    ])
  })

  it('warns on a legend beside a constant color and a name beside a field', () => {
    expect(
      found([
        {
          mark: 'rect',
          encoding: { color: { value: 'red', legend: { title: 'Sites' } } },
        },
        { mark: 'rect', encoding: { color: { field: 'type', name: 'Type' } } },
        { mark: 'rect', encoding: { color: { value: 'red', name: 'Site' } } },
        {
          mark: 'rect',
          encoding: {
            color: { value: 'red', field: 'type', legend: { title: 'T' } },
          },
        },
      ]),
    ).toEqual([
      `warning legend-beside-value ${DISPLAY}.marks[0].encoding.color.legend`,
      `warning name-beside-field ${DISPLAY}.marks[1].encoding.color.name`,
    ])
  })

  it('warns on a text writing a constant beside a field, and takes either alone', () => {
    expect(
      found([
        { mark: 'text', encoding: { text: { value: 'VHL', field: 'id' } } },
        { mark: 'text', encoding: { text: { value: 'VHL' } } },
        { mark: 'text', encoding: { text: 'id' } },
      ]),
    ).toEqual([
      `warning value-beside-field ${DISPLAY}.marks[0].encoding.text.field`,
    ])
  })

  it("warns on a mark's name with no constant to key", () => {
    expect(
      found([{ mark: 'rect', encoding: { color: { name: 'Peaks' } } }], {
        encoding: { color: { field: 'type' } },
      }),
    ).toEqual([
      `warning name-without-constant ${DISPLAY}.marks[0].encoding.color.name`,
    ])
  })

  it('warns on two marks naming one key entry in two colors', () => {
    expect(
      found([
        { mark: 'rect', encoding: { color: { value: 'red', name: 'Peaks' } } },
        { mark: 'rect', encoding: { color: { value: 'blue', name: 'Peaks' } } },
      ]),
    ).toEqual([
      `warning name-two-colors ${DISPLAY}.marks[1].encoding.color.name`,
    ])
  })

  it('warns on a filter entry writing equal beside oneOf', () => {
    expect(
      found([{ mark: 'rect' }], {
        filter: [{ field: 'name', equal: 'a', oneOf: ['b'] }],
      }),
    ).toEqual([`warning equal-and-oneof ${DISPLAY}.filter[0]`])
  })

  it('warns on a scale naming no field once, and on a width range of one number', () => {
    expect(
      found(
        [
          {
            mark: 'link',
            encoding: {
              strokeWidth: { field: 'score', scale: { range: [8] } },
            },
          },
        ],
        { encoding: { color: { scale: { domain: ['a', 'b'] } } } },
      ),
    ).toEqual([
      `warning scale-no-field ${DISPLAY}.encoding.color.scale.domain`,
      `warning width-range ${DISPLAY}.marks[0].encoding.strokeWidth.scale.range`,
    ])
  })

  it('says what a filter written as a string and a y written as an object take', () => {
    expect(
      problemsOf(
        configOf([{ mark: 'bar', encoding: { y: { field: 'score' } } }], {
          filter: 'jexl:feature.score > 1',
        }),
      ).map(p => p.message),
    ).toEqual([
      'expected a string, got {"field":"score"}; write the field name alone, "score"',
      'expected an array of a FieldPredicate, got "jexl:feature.score > 1"',
    ])
  })

  it('reaches every rule of the list', () => {
    expect([...reached].sort()).toEqual(Object.keys(MARK_RULES).sort())
  })
})

describe('a mark display drawing its default plot', () => {
  const manhattan = (display: Record<string, unknown>) => {
    const config = configOf([])
    ;(config.tracks as Record<string, unknown>[])[0]!.displays = [
      { type: 'LinearManhattanDisplay', displayId: 'm', ...display },
    ]
    return problemsOf(config).map(p => `${p.level} ${p.rule} ${p.where}`)
  }

  it('reads the default marks the manifest carries', () => {
    expect(
      configManifest.displays.LinearManhattanDisplay!.slots.find(
        s => s.name === 'marks',
      )!.defaultEntries,
    ).toHaveLength(1)
    expect(manhattan({ transform: [{ type: 'coverage' }] })).toEqual([
      `error unwritten-y ${DISPLAY}.marks[0].encoding.y`,
    ])
  })

  it('checks the display-level slots with no marks written', () => {
    expect(
      manhattan({
        facet: { field: 'chr', transform: [{ type: 'bin', step: -5 }] },
        rows: 'source',
      }),
    ).toEqual([
      `error bin-width ${DISPLAY}.facet.transform[0].step`,
      `warning rows-beside-facet ${DISPLAY}.rows.field`,
    ])
  })

  it('reads a slot written at its default as unwritten, as the display does', () => {
    expect(
      found([
        {
          mark: { type: 'rect', height: { band: 1 } },
          encoding: { y: '', text: 'name', shape: {}, size: {} },
        },
      ]),
    ).toEqual([])
  })
})

describe('where a config holds a marks list', () => {
  const marks = [{ mark: 'rect', encoding: { y: 'score' } }]
  const base = () => configOf([{ mark: 'bar', encoding: { y: 'score' } }])

  // Why the walk is the whole file and an untyped node carrying `marks` is a
  // mark display's: no display type but the mark display and the ones built on
  // it declares the slot on itself, and the multi-way lane tracks carry one
  // under their `layers`, which only their own `marks` list names.
  it('finds a marks slot on the mark displays alone', () => {
    const declares = (slots: unknown): boolean =>
      Array.isArray(slots) &&
      slots.some(slot => isRecord(slot) && slot.name === 'marks')
    expect(
      Object.values(configManifest).flatMap(group =>
        Object.entries(group).flatMap(([type, entry]) =>
          isRecord(entry) && declares(entry.slots) ? [type] : [],
        ),
      ),
    ).toEqual([
      'LinearManhattanDisplay',
      'LinearMarkDisplay',
      'LinearMultiRowFeatureDisplay',
    ])
  })

  it('finds it in displayDefaults', () => {
    const config = base()
    const [track] = config.tracks as Record<string, unknown>[]
    delete track!.displays
    track!.displayDefaults = { marks }
    expect(problemsOf(config).map(p => `${p.rule} ${p.where}`)).toEqual([
      'unread-channel tracks[0].displayDefaults.marks[0].encoding.y',
    ])
  })

  it('finds it on a session track entry, in a view and in a sub-view', () => {
    const entry = { trackId: 'scores', type: 'LinearMarkDisplay', marks }
    const config = {
      ...base(),
      defaultSession: {
        name: 's',
        views: [
          { type: 'LinearGenomeView', assembly: 'hg38', tracks: [entry] },
          {
            type: 'LinearSyntenyView',
            views: [
              { type: 'LinearGenomeView', assembly: 'hg38', tracks: [entry] },
              { type: 'LinearGenomeView', assembly: 'hg38' },
            ],
          },
        ],
      },
    }
    expect(problemsOf(config).map(p => `${p.rule} ${p.where}`)).toEqual([
      'unread-channel defaultSession.views[0].tracks[0].marks[0].encoding.y',
      'unread-channel defaultSession.views[1].views[0].tracks[0].marks[0].encoding.y',
    ])
  })

  it('leaves marks written on a session display node to the schema, which drops them', () => {
    const config = {
      ...base(),
      defaultSession: {
        name: 's',
        views: [
          {
            type: 'LinearGenomeView',
            tracks: [
              {
                type: 'FeatureTrack',
                configuration: 'scores',
                displays: [
                  {
                    type: 'LinearMarkDisplay',
                    configuration: 'scores-LinearMarkDisplay',
                    marks,
                  },
                ],
              },
            ],
          },
        ],
      },
    }
    expect(problemsOf(config).map(p => `${p.rule} ${p.where}`)).toEqual([
      'undefined defaultSession.views[0].tracks[0].displays[0].marks',
    ])
  })
})

describe('a transform step in a config file', () => {
  const stepProblems = (step: Record<string, unknown>) =>
    problemsOf(
      configOf([{ mark: 'bar', encoding: { y: 'score' }, transform: [step] }]),
    ).map(p => `${p.where}: ${p.message}`)
  const STEP = `${DISPLAY}.marks[0].transform[0]`

  it('names its type', () => {
    expect(stepProblems({ step: 1000 })).toEqual([
      `${STEP}: missing "type", one of "filter", "formula", "bin", "aggregate", "window", "coverage", "flatten", "cells", "pileup", "mate"`,
    ])
  })

  it('names a type the list has', () => {
    expect(stepProblems({ type: 'fliter', expr: 'jexl:true' })).toEqual([
      `${STEP}.type: expected one of "filter", "formula", "bin", "aggregate", "window", "coverage", "flatten", "cells", "pileup", "mate", got "fliter"`,
    ])
  })

  it('takes only its own slots, and says a load refuses a key of another step', () => {
    expect(
      stepProblems({ type: 'filter', expr: 'jexl:true', step: 50 }),
    ).toEqual([
      `${STEP}.step: unknown slot "step" — MarkTransform.filter takes type and expr; JBrowse warns on the console and loads without it, so this setting does nothing`,
    ])
  })

  it('reads a slot whose value is itself a choice as that choice', () => {
    expect(stepProblems({ type: 'bin', step: 'wide' })).toEqual([
      `${STEP}.step: expected a number or "auto", got "wide" — bin width in bp, or "auto" to follow the zoom.`,
    ])
    expect(stepProblems({ type: 'bin', step: 'jexl:1000' })).toEqual([
      `${STEP}.step: takes no "jexl:" callback, and "jexl:1000" is one: a slot that takes a callback lists its callback args in the config docs`,
    ])
  })
})

describe('the lift a file takes before the rules read it', () => {
  const slots = configManifest.displays.LinearMarkDisplay!.slots

  it('is what the manifest records of the schema', () => {
    expect(
      liftToSnapshot(
        {
          facet: 'HP',
          marks: [
            {
              encoding: {
                color: { value: 'red' },
                shape: { value: 'triangle-down' },
              },
              transform: [{ type: 'coverage', as: 'depth' }],
            },
            {
              encoding: {
                color: { field: 'score', scale: { domain: [0, 10] } },
              },
            },
          ],
        },
        slots,
      ),
    ).toEqual({
      facet: { field: 'HP' },
      marks: [
        {
          encoding: {
            color: { value: 'red' },
            shape: { value: 'triangle-down' },
          },
          transform: [{ type: 'coverage', as: 'depth' }],
        },
        {
          encoding: {
            color: { field: 'score', scale: { domain: ['0', '10'] } },
          },
        },
      ],
    })
  })
})

function walk(dir: string, name: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory()
      ? walk(path.join(dir, entry.name), name)
      : entry.name === name
        ? [path.join(dir, entry.name)]
        : [],
  )
}

describe('the rule list against the tree', () => {
  const shipped = [
    'test_data/volvox/config_marks.json',
    'test_data/alu_age/config.json',
    'demos/read_marks/config.json',
  ].map(file => path.join(REPO_ROOT, file))

  it.each(shipped)('finds a mark display in %s', file => {
    expect(readFileSync(file, 'utf8')).toContain('LinearMarkDisplay')
  })

  it.each([
    ...new Set([
      ...shipped,
      ...walk(path.join(REPO_ROOT, 'test_data'), 'config.json'),
    ]),
  ])('finds no mark problem in %s', file => {
    const { problems } = validateConfig(JSON.parse(readFileSync(file, 'utf8')))
    expect(
      problems.filter(p => p.rule !== undefined || p.where.includes('marks')),
    ).toEqual([])
  })
})
