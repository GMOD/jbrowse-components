import { specTrackSettings } from './decode.ts'
import { trackFields } from './fields.ts'

test('a row height is the shared Row height menu, with each display its presets', () => {
  const path = (value: number | 'fit', displayType: string) => {
    const step = trackFields['rows.step']!(value, { noun: 'row', displayType })
    return Array.isArray(step) ? undefined : step?.path
  }
  // MAF is always-fit, so a step on it is no click at all
  expect(path(8, 'LinearMafDisplay')).toBeUndefined()
  expect(path(2, 'LinearVariantDisplay')).toBe(
    'Track menu → Row height → Custom... → 2px',
  )
  expect(path('fit', 'LinearVariantDisplay')).toBe(
    'Track menu → Row height → Fit to track height',
  )
})

test("a MAF glyph's share of its row is an Edit plot setting", () => {
  expect(
    stepPaths(
      'alignments.mark',
      { height: { band: 0.9 } },
      'LinearMafDisplay',
    ),
  ).toEqual(['Track menu → Advanced → Edit plot...'])
  expect(
    specTrackSettings({
      trackId: 'maf',
      alignments: { mark: { height: { band: 0.9 } } },
    }).map(([key]) => key),
  ).toEqual(['alignments.mark'])
})

test('an autoscale group is the axis widget of the display it is on', () => {
  expect(
    stepPaths(
      'coverage.encoding.y',
      { scale: { share: 'depth' } },
      'LinearAlignmentsDisplay',
    ),
  ).toEqual(['Track menu → Advanced → Coverage axis... → Share axis with'])
  expect(
    stepPaths(
      'encoding.y',
      { scale: { share: 'depth' } },
      'LinearWiggleDisplay',
    ),
  ).toEqual(['Track menu → Y axis... → Share axis with'])
})

test("wiggle's encoding.y is the bin summary and the axis rows, the mark display's the axis rows", () => {
  expect(stepPaths('encoding.y', 'maxScore', 'LinearWiggleDisplay')).toEqual([
    'Track menu → Resolution → Bin summary → Maximum',
  ])
  expect(
    stepPaths(
      'encoding.y',
      { field: 'minScore', axis: { grid: true } },
      'LinearWiggleDisplay',
    ),
  ).toEqual([
    'Track menu → Resolution → Bin summary → Minimum',
    'Track menu → Y axis... → Grid lines (checked)',
  ])
  expect(
    stepPaths(
      'encoding.y',
      { scale: { type: 'log' } },
      'LinearMarkDisplay',
    ),
  ).toEqual(['Track menu → Y axis... → Scale → Log'])
})

test("a y channel's scale and axis members are axis widget rows", () => {
  expect(
    stepPaths(
      'coverage.encoding.y',
      { scale: { type: 'log', fenceQuantile: 0.99 }, axis: { grid: true } },
      'LinearAlignmentsDisplay',
    ),
  ).toEqual([
    'Track menu → Advanced → Coverage axis... → Scale → Log',
    'Track menu → Advanced → Coverage axis... → Clip extreme outliers (checked)',
    'Track menu → Advanced → Coverage axis... → Grid lines (checked)',
  ])
  expect(stepPaths('encoding.y', 'identity', 'LinearMafDisplay')).toEqual([
    'Track menu → Plot type → Identity bar plot',
  ])
})

test('clustering over a narrower window names that window in its step', () => {
  const settings = {
    runClustering: true,
    clusterRegion: '17:39,000,000-40,500,000',
  }
  const step = trackFields.runClustering!(true, { noun: 'row', settings })
  expect(Array.isArray(step) ? undefined : step?.note).toContain(
    'clusters over 17:39,000,000-40,500,000',
  )
  expect(
    trackFields.clusterRegion!(settings.clusterRegion, { noun: 'row' }),
  ).toEqual([])
})

test('each clustering display names its own run row under Clustering', () => {
  expect(stepPaths('runClustering', true, 'LinearVariantDisplay')).toEqual([
    'Track menu → Clustering → Cluster rows by genotype...',
  ])
  expect(stepPaths('runClustering', true, 'LinearMafDisplay')).toEqual([
    'Track menu → Clustering → Cluster rows by identity...',
  ])
  expect(stepPaths('runClustering', true, 'LinearWiggleDisplay')).toEqual([
    'Track menu → Clustering → Cluster rows by score...',
  ])
  expect(stepPaths('runClustering', true, 'LinearMarkDisplay')).toEqual([
    'Track menu → Clustering → Cluster rows by similarity...',
  ])
  expect(stepPaths('clusterRegion', 'chr1:1-100', 'LinearVariantDisplay')).toEqual(
    [],
  )
})

test('a facet that hides a lane says so whatever it groups by', () => {
  const step = trackFields.facet!(
    { field: 'split', hidden: ['unsplit'] },
    { noun: 'read', displayType: 'LinearAlignmentsDisplay' },
  )
  expect(Array.isArray(step) ? undefined : step?.note).toContain('unsplit')
})

function stepPaths(
  field: string,
  value: unknown,
  displayType: string | undefined,
) {
  const step = trackFields[field]!(value, { noun: 'row', displayType })
  return step === undefined ? [] : [step].flat().map(s => s.path)
}

test('a legend toggle is the same Show row on every display that has a legend', () => {
  for (const displayType of [
    'LinearBasicDisplay',
    'LinearVariantDisplay',
    'LinearMarkDisplay',
  ]) {
    expect(stepPaths('legend.show', false, displayType)).toEqual([
      'Track menu → Show → Show legend (unchecked)',
    ])
  }
  expect(stepPaths('legend.show', true, undefined)).toEqual([])
  expect(stepPaths('legend.show', true, 'LinearArcDisplay')).toEqual([])
})

test("the variant display's rows.field is the Rows radio, unit only the alignments'", () => {
  expect(stepPaths('rows', 'haplotype', 'LinearVariantDisplay')).toEqual([
    'Track menu → Rows → Per haplotype',
  ])
  expect(
    stepPaths('rows', { field: 'sample', sort: ['a'] }, 'LinearVariantDisplay')[0],
  ).toBe('Track menu → Rows → Per sample')
  expect(stepPaths('unit', 'haplotype', 'LinearVariantDisplay')).toEqual([])
})

test('branch lengths are the toggle beside Tree', () => {
  expect(stepPaths('rows.axis.branchLength', false, 'LinearMafDisplay')).toEqual([
    'Track menu → Show → Show tree branch lengths (unchecked)',
  ])
  expect(stepPaths('rows.axis.branchLength', false, 'LinearBasicDisplay')).toEqual([])
})

test('the tree and row separator toggles are Show rows', () => {
  expect(stepPaths('rows.axis.tree', false, 'LinearMafDisplay')).toEqual([
    'Track menu → Show → Show tree (unchecked)',
  ])
  expect(
    stepPaths('rows.axis.grid', true, 'LinearMultiRowFeatureDisplay'),
  ).toEqual(['Track menu → Show → Show row separators (checked)'])
})

test('rows.colors is the arrangement dialog, and a rows.color column stays a Samples row', () => {
  const colors = { a: '#111', b: '#222' }
  expect(
    stepPaths('rows.colors', colors, 'LinearMultiRowFeatureDisplay'),
  ).toEqual(['Track menu → Edit colors/arrangement...'])
  expect(stepPaths('rows.color', 'group', 'LinearVariantDisplay')).toEqual([
    'Track menu → Color by → Samples → Group',
  ])
  expect(
    stepPaths('rows.color', { field: 'group' }, 'LinearVariantDisplay'),
  ).toEqual(['Track menu → Color by → Samples → Group'])
  expect(stepPaths('rows.colors', colors, 'LinearBasicDisplay')).toEqual([])
})

test('a multi-row facet is a Group by row named for its field', () => {
  expect(
    stepPaths(
      'facet',
      { field: 'group', domain: ['x', 'y'] },
      'LinearMultiRowFeatureDisplay',
    ),
  ).toEqual(['Track menu → Group by → group'])
})

test('rows are lanes on a multi-way track and a layout on a wiggle track', () => {
  expect(
    stepPaths(
      'rows',
      { sort: ['a', 'b'], kept: ['a'] },
      'MultiWaySyntenyDisplay',
    ),
  ).toEqual([
    'Track menu → Lanes → Lane menus',
    'Track menu → Lanes → Choose lanes...',
  ])
  expect(
    stepPaths('rows', { sort: ['a'] }, 'MultiWaySyntenyDisplay'),
  ).toEqual(['Track menu → Lanes → Lane menus'])
  expect(stepPaths('rows', '', 'LinearWiggleDisplay')).toEqual([
    'Track menu → Plot type → Overlapping',
  ])
  expect(stepPaths('rows', 'source', 'LinearWiggleDisplay')).toEqual([
    'Track menu → Plot type → Multi-row',
  ])
})

test('marks are added in the plot editor of the mark and Manhattan displays', () => {
  const marks = [{ mark: 'link' }, { mark: 'rule' }]
  expect(stepPaths('marks', marks, 'LinearMarkDisplay')).toEqual([
    'Track menu → Edit marks... → Add mark',
  ])
  expect(stepPaths('marks', marks, 'LinearManhattanDisplay')).toHaveLength(1)
  expect(stepPaths('marks', marks, 'LinearBasicDisplay')).toEqual([])
  expect(stepPaths('marks', [], 'LinearMarkDisplay')).toEqual([])
})

test('a gene color with its own scale is typed into the multi-way plot editor', () => {
  expect(
    stepPaths(
      'encoding.color',
      { field: 'jexl:feature.name', scale: { domain: ['a'], range: ['red'] } },
      'MultiWaySyntenyDisplay',
    ),
  ).toEqual(['Track menu → Advanced → Edit plot...'])
  expect(
    stepPaths('encoding.color', 'strand', 'MultiWaySyntenyDisplay'),
  ).toEqual([])
})

test('a size preset needs no display type, since only the canvas base declares it', () => {
  expect(stepPaths('compactness', 'compact', undefined)).toEqual([
    'Track menu → Feature height → Compact',
  ])
  expect(stepPaths('collapsed', true, undefined)).toEqual([
    'Track menu → Feature height → Collapsed (checked)',
  ])
  expect(
    stepPaths('collapsed', true, 'LinearAlignmentsDisplay'),
  ).toEqual([])
})

test('read connections are the Connection band radios', () => {
  expect(
    stepPaths('readConnections', 'cloud', 'LinearAlignmentsDisplay'),
  ).toEqual(['Track menu → Read connections → Read cloud'])
  expect(
    stepPaths('readConnections', 'off', 'LinearAlignmentsDisplay'),
  ).toEqual(['Track menu → Read connections → None'])
})

test('alignments fit is a Read height radio and grow an Advanced → Track height radio', () => {
  expect(stepPaths('heightMode', 'fit', 'LinearAlignmentsDisplay')).toEqual([
    'Track menu → Row height → Fit to track height',
  ])
  expect(stepPaths('heightMode', 'grow', 'LinearAlignmentsDisplay')).toEqual([
    'Track menu → Advanced → Track height → Grow the track',
  ])
  expect(stepPaths('heightMode', 'fit', 'LinearBasicDisplay')).toEqual([
    'Track menu → Feature height → When features overflow → Fit to track height',
  ])
})

test("a filter list's entries are the rows that write them", () => {
  expect(
    stepPaths('filter', ['jexl:feature.score > 5'], 'LinearBasicDisplay'),
  ).toEqual(['Track menu → Filter by → add the expression'])
  expect(stepPaths('filter', ['geneLike'], 'LinearBasicDisplay')).toEqual([
    'Track menu → Filter by → Genes → Only genes',
  ])
  expect(
    stepPaths(
      'filter',
      [{ field: 'geneLike', equal: false }],
      'LinearBasicDisplay',
    ),
  ).toEqual(['Track menu → Filter by → Genes → Hide genes'])
  expect(
    stepPaths(
      'filter',
      [{ field: 'missingness', lte: 0.1 }],
      'LinearVariantDisplay',
    ),
  ).toEqual(['Track menu → Filter by → Missingness → 0.10'])
  expect(
    stepPaths(
      'filter',
      [
        { field: 'split', equal: true },
        { field: 'junction.reads', gte: 3 },
        { field: 'junction.canonical', equal: true },
      ],
      'LinearAlignmentsDisplay',
    ),
  ).toEqual([
    'Track menu → Filter by → Split reads → Only split reads',
    'Track menu → Filter by → More filters... → Aggregate arcs → Min reads at a junction → 3',
    'Track menu → Filter by → Non-canonical junctions → Hide non-canonical junctions',
  ])
  expect(
    stepPaths('filter', [{ field: 'mapq', gte: 20 }], 'LinearAlignmentsDisplay'),
  ).toEqual(['Track menu → Filter by → More filters...'])
})

test('data flattens member by member, and each display reads its own resolution', () => {
  expect(
    specTrackSettings({
      trackId: 'hic',
      type: 'LinearHicDisplay',
      data: { resolution: -2, normalization: 'NONE' },
    }),
  ).toEqual([
    ['type', 'LinearHicDisplay'],
    ['data.resolution', -2],
    ['data.normalization', 'NONE'],
  ])
  const note = (displayType: string) => {
    const step = trackFields['data.resolution']!(-2, { noun: 'row', displayType })
    return Array.isArray(step) ? undefined : step?.note
  }
  expect(note('LinearHicDisplay')).toContain('Click Coarser 2 times')
  expect(note('LinearWiggleDisplay')).toContain('this figure uses')
  expect(stepPaths('data.normalization', 'NONE', 'LinearHicDisplay')).toEqual([
    'Track menu → Normalization → NONE',
  ])
})

test('a per-base methylation layer is one Color by radio, its filter Filter by rows', () => {
  expect(
    stepPaths(
      'pileup.bases',
      {
        show: true,
        encoding: { color: 'modifications' },
        unmodified: { show: true },
        filter: [{ field: 'code', oneOf: ['m'] }],
      },
      'LinearAlignmentsDisplay',
    ),
  ).toEqual([
    'Track menu → Color by → Modifications',
    'Track menu → Color by → Show unmethylated in blue',
    'Track menu → Filter by → More filters... → Modifications → Modification types',
  ])
  expect(
    stepPaths(
      'pileup.bases',
      {
        show: true,
        encoding: { color: 'bisulfite' },
        filter: [{ field: 'context', oneOf: ['CHG'] }],
      },
      'LinearAlignmentsDisplay',
    ),
  ).toEqual([
    'Track menu → Color by → Bisulfite / EM-seq',
    'Track menu → Color by → Cytosine context → CHG',
  ])
  for (const contextEntry of [
    { field: 'context' },
    { field: 'context', oneOf: ['CG', 'CHG', 'CHH'] },
  ]) {
    expect(
      stepPaths(
        'pileup.bases',
        {
          show: true,
          encoding: { color: 'bisulfite' },
          filter: [contextEntry],
        },
        'LinearAlignmentsDisplay',
      ),
    ).toEqual([
      'Track menu → Color by → Bisulfite / EM-seq',
      'Track menu → Color by → Cytosine context → All cytosines',
    ])
  }
})

test('a written context set names the radio holding the same set', () => {
  const contextStep = (context: Record<string, unknown>) =>
    stepPaths(
      'pileup.bases',
      {
        show: true,
        encoding: { color: 'bisulfite' },
        filter: [{ field: 'context', ...context }],
      },
      'LinearAlignmentsDisplay',
    ).slice(1)
  expect(contextStep({ oneOf: ['CHH', 'CHG'] })).toEqual([
    'Track menu → Color by → Cytosine context → Non-CpG (CHG + CHH)',
  ])
  expect(contextStep({ equal: 'CHH' })).toEqual([
    'Track menu → Color by → Cytosine context → CHH',
  ])
  expect(contextStep({ oneOf: ['CG', 'CHG'] })).toEqual([])
})
