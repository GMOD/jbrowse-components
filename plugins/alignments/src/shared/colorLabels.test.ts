import { colorForField } from '@jbrowse/display-kit/colorConfigSchema'

import { bakedColorScale } from '../LinearAlignmentsDisplay/bakedColorScale.ts'
import { makeTestPalette } from '../LinearAlignmentsDisplay/testUtils.ts'
import { pairColorType } from '../features/arcs/arcColors.ts'
import { connectorCategories } from '../features/linkedReads/computeOverlay.ts'
import {
  alignmentsColorEncoding,
  readColorFieldOf,
  declaredReadLabels,
  isBakedField,
} from './alignmentsColor.ts'
import { colorSettingOf } from './colorSetting.fixture.ts'
import {
  arcColorCategoryLabel,
  colorRampScales,
  getAlignmentsColorScales,
  getArcLegendItems,
  junctionLegend,
  getReadDisplayLegendItems,
  readCategoryLabelOverrides,
  readColorCategoryLabel,
} from './legendUtils.ts'

import type { ReadColorCategory } from '../LinearAlignmentsDisplay/colorUtils.ts'
import type { LegendItem } from '@jbrowse/core/ui'
import type { ColorSlots } from '@jbrowse/core/util/colorScale'

function keyOf(
  color: ColorSlots,
  labels: string[],
  present: ReadColorCategory[],
  presentTagValues?: ReadonlySet<string>,
) {
  const encoding = alignmentsColorEncoding(colorSettingOf(color))
  const colorField = readColorFieldOf(encoding)
  const declared = declaredReadLabels(encoding, labels)
  return {
    declared,
    labels: getReadDisplayLegendItems({
      colorField,
      palette: makeTestPalette(),
      presentCategories: new Set(present),
      presentTagValues,
      bakedScale: isBakedField(colorField)
        ? bakedColorScale(colorField, encoding, undefined, undefined)
        : undefined,
      labels: declared,
    }).map(i => i.label),
    hover: (c: ReadColorCategory) =>
      readColorCategoryLabel(
        c,
        readCategoryLabelOverrides(colorField, declared.categories),
      ),
  }
}

describe('scale.names names the key rows range colors', () => {
  test('a label names the preset level its domain entry names', () => {
    const { labels, hover } = keyOf(
      {
        field: 'insertSizeAndOrientation',
        scale: { type: 'ordinal', domain: ['RR', 'LL'] },
      },
      ['Inverted'],
      ['normalInsert', 'pairRR', 'pairLL'],
    )
    const own = keyOf(
      { field: 'insertSizeAndOrientation' },
      [],
      ['normalInsert', 'pairLL'],
    )
    expect(labels.toSorted()).toEqual([...own.labels, 'Inverted'].toSorted())
    expect(hover('pairRR')).toBe('Inverted')
  })

  test("with no domain a preset field's own levels take the labels in order", () => {
    expect(
      keyOf({ field: 'strand' }, ['Plus', 'Minus'], []).declared.categories,
    ).toEqual({ fwdStrand: 'Plus', revStrand: 'Minus' })
    expect(
      keyOf(
        { field: 'insertSizeAndOrientation' },
        ['Too close', 'Expected', 'Too far'],
        [],
      ).declared.categories,
    ).toEqual({
      shortInsert: 'Too close',
      normalInsert: 'Expected',
      longInsert: 'Too far',
    })
  })

  test('with no domain the eleventh name is the reverse split segment and the twelfth the forward', () => {
    const names = Array.from({ length: 12 }, (_, i) => `level ${i}`)
    const { declared, labels, hover } = keyOf(
      { field: 'insertSizeAndOrientation' },
      names,
      ['fwdStrand', 'revStrand'],
    )
    expect([
      declared.categories.revStrand,
      declared.categories.fwdStrand,
    ]).toEqual(['level 10', 'level 11'])
    expect(labels).toEqual(['level 11', 'level 10'])
    expect(hover('revStrand')).toBe('level 10')
  })

  test('a tag names its domain values and the read with no value', () => {
    const { labels, hover } = keyOf(
      { field: 'tags.HP', scale: { domain: ['1', '2', ''] } },
      ['Maternal', 'Paternal', 'Unphased'],
      ['tag', 'noTagValue'],
      new Set(['1', '2']),
    )
    expect(labels).toEqual(['Maternal', 'Paternal', 'Unphased'])
    expect(hover('noTagValue')).toBe('Unphased')
  })

  test('a threshold over a tag names its bins from the lowest', () => {
    expect(
      keyOf(
        { field: 'tags.NM', scale: { type: 'threshold', domain: ['5'] } },
        ['Few edits'],
        ['tag'],
      ).labels,
    ).toEqual(['Few edits', 'tags.NM ≥ 5'])
  })

  test('an empty entry keeps its own name', () => {
    expect(
      keyOf(
        { field: 'tags.HP', scale: { domain: ['1', '2'] } },
        ['', 'Paternal'],
        ['tag'],
        new Set(['1', '2']),
      ).labels,
    ).toEqual(['1', 'Paternal'])
  })

  test('the arc key, the arc hover and the connection curves name the bucket as the read key does', () => {
    const { declared } = keyOf(
      {
        field: 'insertSizeAndOrientation',
        scale: { type: 'ordinal', domain: ['RR'] },
      },
      ['Inverted'],
      [],
    )
    const palette = makeTestPalette()
    expect(
      getArcLegendItems(new Set(['pairRR']), palette, declared.categories)[0]!
        .label,
    ).toBe('Inverted')
    expect(arcColorCategoryLabel('pairRR', declared.categories)).toBe(
      'Inverted',
    )
    expect(
      getArcLegendItems(
        connectorCategories([pairColorType(3, 0, undefined)]),
        palette,
        declared.categories,
      )[0]!.label,
    ).toBe('Inverted')
  })
})

describe('a split level names the split arcs that paint its color', () => {
  const { declared } = keyOf(
    {
      field: 'insertSizeAndOrientation',
      scale: { type: 'ordinal', domain: ['splitDuplication', 'LL'] },
    },
    ['Tandem dup', 'Left ends'],
    [],
  )
  const names = declared.categories
  const palette = makeTestPalette()

  test('in the arc hover, where a pair name reaches pairs alone', () => {
    expect(arcColorCategoryLabel('splitBack', names)).toBe('Tandem dup')
    expect(arcColorCategoryLabel('pairLL', names)).toBe('Left ends')
    expect(arcColorCategoryLabel('splitInvLL', names)).toBe(
      'Split read (inversion, LL-type)',
    )
  })

  test('in one key row for the arcs, the aggregate arcs and the reads', () => {
    const arcs = getArcLegendItems(new Set(['splitBack']), palette, names)
    const scales = getAlignmentsColorScales({
      legendItems: () => [{ color: arcs[0]!.color, label: 'Tandem dup' }],
      arcLegendTitle: 'Arc colors',
      arcLegendItems: () => arcs,
      junctionLegend: junctionLegend(
        new Set(),
        palette,
        new Set(['splitBack']),
      ),
      declaredNames: names,
    })
    expect(
      scales.flatMap(s =>
        s.kind === 'categorical' ? s.entries.map(e => e.label) : [],
      ),
    ).toEqual(['Tandem dup'])
  })
})

describe('legend.title heads the key the color channel draws', () => {
  const model = (reads: LegendItem[], arcs: LegendItem[] = []) => ({
    legendItems: () => reads,
    arcLegendTitle: 'Arc colors',
    arcLegendItems: () => arcs,
    junctionLegend: { strands: [], rows: [] },
  })
  const titles = (scales: ReturnType<typeof getAlignmentsColorScales>) =>
    scales
      .filter(s => s.kind === 'ramp' || s.entries.length > 0)
      .map(s => s.title)
  const HP = [{ color: '#f00', label: '1' }]

  test('unset keeps "Read colors", a title replaces it and "" draws none', () => {
    expect(titles(getAlignmentsColorScales(model(HP)))).toEqual(['Read colors'])
    expect(
      titles(
        getAlignmentsColorScales({ ...model(HP), colorTitle: 'Haplotype' }),
      ),
    ).toEqual(['Haplotype'])
    expect(
      titles(getAlignmentsColorScales({ ...model(HP), colorTitle: '' })),
    ).toEqual([''])
  })

  test('merged with the arcs, the title stands in for "Read"', () => {
    const merged = model(
      [{ color: '#aaa', label: 'LR - Normal pair orientation' }],
      [{ color: '#aaa', label: 'Normal' }],
    )
    expect(
      titles(
        getAlignmentsColorScales({ ...merged, colorTitle: 'Orientation' }),
      ),
    ).toEqual(['Orientation and arc colors'])
    expect(
      titles(getAlignmentsColorScales({ ...merged, colorTitle: '' })),
    ).toEqual([''])
  })

  test('a ramp fill takes the title on its bar and leaves the read rows theirs', () => {
    const ramps = colorRampScales({
      colorField: 'tags.NM',
      baseLayer: undefined,
      bakedScale: bakedColorScale(
        'tags.NM',
        { field: 'tags.NM', scale: 'linear', reverse: false },
        undefined,
        [0, 10],
      ),
      linearFieldExtent: [0, 10],
      baseQualityExtent: undefined,
    })
    expect(
      titles(
        getAlignmentsColorScales({
          ...model([{ color: '#f0f', label: 'Supplementary/split' }]),
          ramps,
          colorTitle: 'MAPQ',
        }),
      ),
    ).toEqual(['MAPQ', 'Read colors'])
  })
})

test('a color pick over the same field keeps the names and title, a new field drops them', () => {
  const written: ColorSlots = {
    field: 'tags.HP',
    scale: { domain: ['1', '2'], names: ['Maternal', 'Paternal'] },
    legend: { title: 'Haplotype' },
  }
  expect(colorForField(written, 'tags.HP')).toMatchObject({
    scale: { names: ['Maternal', 'Paternal'] },
    legend: { title: 'Haplotype' },
  })
  expect(colorForField(written, 'tags.NM')).not.toHaveProperty('scale')
})
