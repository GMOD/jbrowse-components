import { SimpleFeature } from '@jbrowse/core/util'
import {
  NO_VALUE_LABEL,
  categoricalField,
} from '@jbrowse/core/util/categoricalField'
import { NO_CATEGORY_COLOR } from '@jbrowse/core/util/color'
import { cssColorToABGR } from '@jbrowse/core/util/colorBits'
import { UNIVERSAL_FIELD_PRESETS } from '@jbrowse/core/util/colorScale'
import {
  colorEncodingOf,
  colorFieldOf,
  colorSnapshotOf,
} from '@jbrowse/display-kit/colorConfigSchema'
import {
  CIGAR_OP_D,
  CIGAR_OP_I,
  CIGAR_OP_N,
  LEGEND_CHIP_ALPHA_FLOOR,
  bandGroundColor,
  bandInk,
  colorSchemes,
  legendChipColor,
} from '@jbrowse/synteny-core'

import { geneColorConfigSchema } from './geneColorConfigSchema.ts'
import {
  anchorLineKey,
  declaresOneKey,
  drawnRibbonScales,
  fadedRibbonScales,
  keyRowsOf,
  laneColorKey,
  laneFieldKey,
  laneSequenceKey,
  mergeSharedFieldKey,
  ribbonColorKey,
  ribbonColorScales,
  stackGeneKey,
} from './legend.ts'
import { RIBBON_GREY } from './ribbonColorConfigSchema.ts'

import type { GlyphHit } from './multiwayRenderTypes.ts'
import type { CategoricalEntry, ColorScale } from '@jbrowse/core/ui/colorScale'

const hit = (
  uniqueId: string,
  x1: number,
  x2: number,
  css: string,
  name?: string,
  key?: string,
  { lane = 'grape', refName = 'ctgA', start = 0 } = {},
): GlyphHit => ({
  lane,
  x1,
  x2,
  y1: 0,
  y2: 10,
  feature: new SimpleFeature({
    uniqueId,
    name,
    refName: 'anchorCtg',
    start: 0,
    end: 1,
  }),
  label: name ?? uniqueId,
  locus: { refName, start, end: start + 1, name: name ?? uniqueId },
  fill: { css, packed: cssColorToABGR(css), key },
})

test('the key names the drawn colors left to right', () => {
  expect(
    laneColorKey(
      [hit('b', 300, 400, '#0f0', 'atpB'), hit('a', 100, 200, '#f00', 'atpA')],
      [0, 800],
    ),
  ).toEqual([
    { value: 'atpA', label: 'atpA', color: '#f00' },
    { value: 'atpB', label: 'atpB', color: '#0f0' },
  ])
})

test('a second name on a color already keyed is dropped', () => {
  expect(
    laneColorKey(
      [hit('a', 100, 200, '#f00', 'atpA'), hit('b', 300, 400, '#f00', 'atpB')],
      [0, 800],
    ),
  ).toEqual([{ value: 'atpA', label: 'atpA', color: '#f00' }])
})

test('two colors on one name are told apart by the lane each is on, and in one lane by the locus too', () => {
  const labels = (hits: GlyphHit[]) =>
    laneColorKey(hits, [0, 800]).map(e => [e.label, e.color])
  const [peach, cacao] = [{ lane: 'peach' }, { lane: 'cacao' }]
  expect(
    labels([
      hit('a', 100, 200, '#f00', 'TP53', undefined, peach),
      hit('b', 110, 210, '#00f', 'TP53', undefined, cacao),
      hit('c', 300, 400, '#0f0', 'WRAP53', undefined, cacao),
      hit('d', 310, 410, '#f00', 'WRAP53', undefined, peach),
      hit('e', 500, 600, '#ff0', 'EFNB3', undefined, cacao),
    ]),
  ).toEqual([
    ['TP53 (peach)', '#f00'],
    ['TP53 (cacao)', '#00f'],
    ['WRAP53 (cacao)', '#0f0'],
    ['EFNB3', '#ff0'],
  ])
  expect(
    labels([
      hit('a', 100, 200, '#f00', 'trnA', undefined, peach),
      hit('b', 300, 400, '#00f', 'trnA', undefined, { ...peach, start: 1999 }),
      hit('c', 500, 600, '#0f0', 'trnA', undefined, cacao),
    ]),
  ).toEqual([
    ['trnA (peach ctgA:1)', '#f00'],
    ['trnA (peach ctgA:2,000)', '#00f'],
    ['trnA (cacao)', '#0f0'],
  ])
})

test('an unnamed feature names no color', () => {
  expect(
    laneColorKey(
      [hit('a', 100, 200, '#f00'), hit('b', 300, 400, '#0f0', 'atpB')],
      [0, 800],
    ),
  ).toEqual([{ value: 'atpB', label: 'atpB', color: '#0f0' }])
})

test('a hit off the window is not named', () => {
  expect(
    laneColorKey(
      [
        hit('a', -400, -300, '#f00', 'atpA'),
        hit('b', 300, 400, '#0f0', 'atpB'),
      ],
      [0, 800],
    ),
  ).toEqual([{ value: 'atpB', label: 'atpB', color: '#0f0' }])
})

test('a gene straddling the left edge is still named', () => {
  expect(laneColorKey([hit('a', -50, 50, '#f00', 'atpA')], [0, 800])).toEqual([
    { value: 'atpA', label: 'atpA', color: '#f00' },
  ])
})

test('a field keys the values on screen through the channel', () => {
  const field = categoricalField('cluster', { domain: ['rbcL'] })
  const [scale] = laneFieldKey(
    [
      hit('a', 100, 200, field.color('psbA'), 'x', 'psbA'),
      hit('b', 300, 400, field.color('rbcL'), 'y', 'rbcL'),
      hit('c', 500, 600, field.color(''), 'z', ''),
      hit('d', -400, -300, field.color('atpA'), 'w', 'atpA'),
    ],
    [0, 800],
    field,
  )
  expect(scale?.title).toBe('Gene cluster')
  expect(
    scale?.kind === 'categorical' ? scale.entries.map(e => e.label) : [],
  ).toEqual(['rbcL', 'psbA', NO_VALUE_LABEL])
})

test("a field's unknown paints the values its domain leaves out one row, Other", () => {
  const field = categoricalField('cluster', {
    domain: ['rbcL'],
    unknown: '#cccccc',
  })
  const [scale] = laneFieldKey(
    [
      hit('a', 100, 200, field.color('psbA'), 'x', 'psbA'),
      hit('b', 300, 400, field.color('rbcL'), 'y', 'rbcL'),
      hit('c', 500, 600, field.color('atpA'), 'z', 'atpA'),
    ],
    [0, 800],
    field,
  )
  expect(
    scale?.kind === 'categorical' ? scale.entries.map(e => e.label) : [],
  ).toEqual(['rbcL', 'Other'])
})

test('the gene color config carries unknown to the field it paints through', () => {
  const conf = geneColorConfigSchema.create({
    field: 'cluster',
    scale: { domain: ['rbcL'], unknown: '#cccccc' },
  })
  const field = colorFieldOf(colorEncodingOf(colorSnapshotOf(conf)))
  expect(field?.color('psbA')).toBe('#cccccc')
})

test("color's title and names head and name the field's key", () => {
  const field = categoricalField('cluster', {
    domain: ['rbcL'],
    names: ['RuBisCO'],
  })
  const [scale] = laneFieldKey(
    [
      hit('a', 100, 200, field.color('psbA'), 'x', 'psbA'),
      hit('b', 300, 400, field.color('rbcL'), 'y', 'rbcL'),
    ],
    [0, 800],
    field,
    'Ortholog group',
  )
  expect(scale?.title).toBe('Ortholog group')
  expect(
    scale?.kind === 'categorical' ? scale.entries.map(e => e.label) : [],
  ).toEqual(['RuBisCO', 'psbA'])
})

test('the ribbon key is the strand pair, in the genes’ strand colors', () => {
  const [forward, reverse] = UNIVERSAL_FIELD_PRESETS.strand.scale.range
  expect(ribbonColorKey('strand')).toEqual([
    expect.objectContaining({
      label: 'Same direction',
      color: forward,
    }),
    expect.objectContaining({
      label: 'Inverted',
      color: reverse,
    }),
  ])
})

test('the strand key says the same of lanes read against an anchor, whose line has its own key', () => {
  expect(
    ribbonColorKey('strand', {}, { against: 'hg38' }).map(e => e.label),
  ).toEqual(['Same direction', 'Inverted'])
})

test('a graph source names the shared graph node, and a configured name still wins', () => {
  expect(
    ribbonColorKey('strand', {}, { graphNodes: true }).map(e => e.label),
  ).toEqual(['Same graph node as lane above', 'Same graph node, inverted'])
  expect(
    ribbonColorKey('strand', {}, { graphNodes: true, against: 'hg38' }).map(
      e => e.label,
    ),
  ).toEqual(['Same graph node as hg38', 'Same graph node, inverted'])
  expect(
    ribbonColorKey(
      'strand',
      {},
      { graphNodes: true, names: ['Forward', 'Flipped'] },
    ).map(e => e.label),
  ).toEqual(['Forward', 'Flipped'])
})

test('the key to the anchor’s line is a line in its ink, named for the side of the lanes it lies on, and none where none is drawn', () => {
  const [scale] = anchorLineKey('hg38', 'above')
  expect(scale?.kind === 'categorical' && scale.entries).toEqual([
    {
      value: 'anchor-line',
      label: 'hg38, above each lane',
      color: bandInk().text,
      swatches: [{ color: 'transparent', line: bandInk().text }],
    },
  ])
  expect(anchorLineKey('hg38', undefined)).toEqual([])
  // lanes that join their neighbours are read against no one name
  expect(anchorLineKey(undefined, 'above')).toEqual([])
})

test('the lane key names the sequence bar, where one is drawn', () => {
  const labels = (barred: boolean) =>
    laneSequenceKey(barred, 'haplotype').flatMap(scale =>
      scale.kind === 'categorical' ? scale.entries.map(e => e.label) : [],
    )
  expect(labels(false)).toEqual([])
  expect(labels(true)).toEqual(['Haplotype sequence'])
})

test('the ribbon key names a drawn mismatch, and only while one is drawn', () => {
  expect(
    ribbonColorKey('strand', {}, { against: 'hg38', mismatch: 'brown' }).at(-1),
  ).toEqual({
    value: 'mismatch',
    label: 'Differs from hg38, same length',
    color: 'brown',
  })
  expect(ribbonColorKey(undefined, {}, { mismatch: 'brown' })).toHaveLength(1)
  expect(ribbonColorKey('strand', {}, { against: 'hg38' })).toHaveLength(2)
})

describe('the painted indels’ entries', () => {
  const { D, I, N } = colorSchemes.strand.cigarColors
  const ALL = CIGAR_OP_I | CIGAR_OP_D | CIGAR_OP_N

  test('a graph source says what its walks do, and never deletion or insertion', () => {
    const key = (indels: number) =>
      ribbonColorKey(
        'strand',
        {},
        { against: 'hg38', graphNodes: true, indels },
      ).slice(2)
    expect(key(CIGAR_OP_I | CIGAR_OP_D)).toEqual([
      { value: 'indel:D', label: 'Skips part of hg38', color: D },
      { value: 'indel:I', label: 'Adds sequence', color: I },
    ])
    expect(key(CIGAR_OP_N).map(e => e.label)).toEqual(['Skips part of hg38'])
    expect(key(0)).toEqual([])
    for (const field of ['strand', 'identity', undefined]) {
      const words = ribbonColorScales(
        field,
        { identity: { min: 0, max: 1 } },
        { graphNodes: true, indels: ALL },
      ).flatMap(scale =>
        scale.kind === 'categorical' ? scale.entries.map(e => e.label) : [],
      )
      expect(words).toContain('Adds sequence')
      expect(words.filter(w => w.startsWith('Skips'))).toHaveLength(1)
      expect(words.join(' ')).not.toMatch(/deletion|insertion/i)
    }
  })

  test('any other source keeps the two-way view’s words, one entry per op drawn', () => {
    const key = (indels: number) =>
      ribbonColorKey('strand', {}, { against: 'hg38', indels }).slice(2)
    expect(key(ALL)).toEqual([
      { value: 'indel:D', label: 'deletion', color: D },
      { value: 'indel:N', label: 'skip', color: N },
      { value: 'indel:I', label: 'insertion', color: I },
    ])
    expect(key(CIGAR_OP_I).map(e => e.label)).toEqual(['insertion'])
  })

  test('they stay beside the drawn fills, at the ribbons’ opacity, on a ramp’s key too', () => {
    const drawn = (field: string) =>
      fadedRibbonScales(
        drawnRibbonScales(
          ribbonColorScales(
            field,
            { identity: { min: 0, max: 1 } },
            { graphNodes: true, against: 'hg38', indels: CIGAR_OP_D },
          ),
          new Set([
            cssColorToABGR(UNIVERSAL_FIELD_PRESETS.strand.scale.range[0]) &
              0xffffff,
          ]),
        ),
        0.7,
      ).flatMap(scale => (scale.kind === 'categorical' ? scale.entries : []))
    expect(drawn('strand').map(e => e.label)).toEqual([
      'Same graph node as hg38',
      'Skips part of hg38',
    ])
    // #a020f0 at 0.7 over white
    const purple = 'rgb(189,99,245)'
    expect(drawn('strand')[1]!.color).toBe(purple)
    expect(drawn('identity').map(e => e.color)).toEqual([purple])
  })
})

test('the strand key takes the colors range writes and the names it gives', () => {
  expect(
    ribbonColorKey(
      'strand',
      {},
      { paint: { range: ['gold', 'black'] }, names: ['Kept', 'Flipped'] },
    ),
  ).toEqual([
    { value: 'same', label: 'Kept', color: 'gold' },
    { value: 'inverted', label: 'Flipped', color: 'black' },
  ])
})

test('a measurement in bins keys them under the ribbons heading', () => {
  const [scale] = ribbonColorScales('mapq', {
    mappingQual: { min: 0, max: 60 },
  })
  expect(scale).toMatchObject({
    kind: 'categorical',
    id: 'ribbons',
    title: 'Ribbon mapping quality',
  })
  expect(
    scale?.kind === 'categorical' && scale.entries.map(e => e.label),
  ).toEqual([
    'MAPQ 30+ (high confidence)',
    'MAPQ 10-29',
    'MAPQ 1-9 (low)',
    'MAPQ 0 (multi-mapping)',
  ])
})

test('the other two ribbon modes key no rows', () => {
  expect(ribbonColorKey('default')).toEqual([])
  expect(ribbonColorKey('identity')).toEqual([])
})

test('a measurement keys the ramp it paints, and nothing where no ribbon carries one', () => {
  const [scale] = ribbonColorScales('identity', {
    identity: { min: 0.5, max: 1 },
  })
  expect(scale!.kind).toBe('ramp')
  expect(scale!.id).toBe('ribbons')
  expect(scale!.title).toBe('Ribbon identity')
  expect(
    ribbonColorScales('dnds', { dnds: { min: 0, max: 3 } })[0]!.title,
  ).toBe('Ribbon dN/dS')
  expect(ribbonColorScales('identity', {})).toEqual([
    {
      kind: 'categorical',
      id: 'ribbons',
      title: 'Ribbon colors',
      entries: [],
    },
  ])
})

test("a measurement's no-value chip blends at the ribbons' alpha where one is given", () => {
  const noValueColor = (alpha?: number) =>
    ribbonColorScales(
      'identity',
      { identity: { min: 0.5, max: 1, missing: true } },
      { slotColor: '#ff0000', alpha },
    ).flatMap(scale =>
      scale.id === 'noValue' && scale.kind === 'categorical'
        ? scale.entries.map(e => e.color)
        : [],
    )
  expect(noValueColor()).toEqual(['#ff0000'])
  expect(noValueColor(0.7)).toEqual([
    legendChipColor('#ff0000', 0.7, bandGroundColor()),
  ])
})

test("the ribbons' declared ramp keys its pinned end", () => {
  const [scale] = ribbonColorScales(
    'identity',
    { identity: { min: 0.5, max: 1 } },
    { paint: { domainMin: 0.9 } },
  )
  expect(scale!.kind === 'ramp' && scale!.domain).toEqual([0.9, 1])
})

test('a pair with no value is keyed in the color it paints', () => {
  const slot = 'rgba(130,130,130,0.3)'
  const [, noValue] = ribbonColorScales(
    'identity',
    { identity: { min: 0.5, max: 1, missing: true } },
    { slotColor: slot },
  )
  expect(noValue).toMatchObject({
    entries: [{ label: NO_VALUE_LABEL, color: slot }],
  })
  const [, invalid] = ribbonColorScales(
    'identity',
    { identity: { min: 0.5, max: 1, missing: true } },
    { slotColor: slot, paint: { invalid: 'gold' } },
  )
  expect(invalid).toMatchObject({
    entries: [{ label: NO_VALUE_LABEL, color: 'gold' }],
  })
  const rows = ribbonColorKey(
    'group',
    { group: { labels: ['B1'], colors: {}, missing: true } },
    { slotColor: slot },
  )
  expect(rows.at(-1)!.color).toBe(slot)
})

test("a text column's missing value is keyed in the color scale.invalid names", () => {
  const rows = ribbonColorKey(
    'group',
    { group: { labels: ['B1'], colors: {}, missing: true } },
    { slotColor: 'grey', paint: { invalid: 'gold' } },
  )
  expect(rows.at(-1)!.color).toBe('gold')
})

test('an attribute ribbon mode keys a row per label', () => {
  const rows = ribbonColorKey('group', {
    group: {
      labels: ['B1', 'A1a'],
      colors: { A1a: '#4DB5E3' },
      missing: true,
    },
  })
  expect(rows.map(r => r.label)).toEqual(['B1', 'A1a', NO_VALUE_LABEL])
  expect(rows[1]!.color).toBe('#4DB5E3')
  expect(rows[2]).toEqual({
    value: NO_VALUE_LABEL,
    label: NO_VALUE_LABEL,
    color: NO_CATEGORY_COLOR,
    missing: true,
  })
  expect(ribbonColorKey('group')).toEqual([])
  const labels = Array.from({ length: 33 }, (_, i) => `L${i}`)
  const many = ribbonColorKey('group', {
    group: {
      labels,
      colors: Object.fromEntries(
        labels.map((l, i) => [l, `#${(i + 1).toString(16).padStart(6, '0')}`]),
      ),
      missing: true,
    },
  })
  expect(many.map(r => r.label)).toEqual([...labels, NO_VALUE_LABEL])
})

test('a drawn text column too long to list summarizes, its 30 labels and no-value row do not', () => {
  const keyOf = (count: number) => {
    const labels = Array.from({ length: count }, (_, i) => `L${i}`)
    const colors = labels.map(
      (_, i) => `#${(i + 1).toString(16).padStart(6, '0')}`,
    )
    const [scale] = drawnRibbonScales(
      ribbonColorScales(
        'group',
        {
          group: {
            labels,
            colors: Object.fromEntries(labels.map((l, i) => [l, colors[i]!])),
            missing: true,
          },
        },
        { slotColor: '#aaaaaa' },
      ),
      new Set([...colors, '#aaaaaa'].map(c => cssColorToABGR(c) & 0xffffff)),
    )
    return scale?.kind === 'categorical' ? scale : undefined
  }
  expect(keyOf(33)?.summarize).toEqual({ values: 33 })
  expect(keyOf(33)?.entries).toHaveLength(34)
  expect(keyOf(30)?.summarize).toBeUndefined()
  expect(keyOf(30)?.entries).toHaveLength(31)
})

test("the ribbon color's title and names head and name the ribbons' key", () => {
  const ranges = {
    group: { labels: ['C1', 'B1'], colors: {}, domain: ['C1'] },
  }
  const [scale] = ribbonColorScales('group', ranges, {
    names: ['Core'],
    title: 'Gene family',
  })
  expect(scale?.title).toBe('Gene family')
  expect(
    scale?.kind === 'categorical' ? scale.entries.map(e => e.label) : [],
  ).toEqual(['Core', 'B1'])
  expect(ribbonColorScales('group', ranges)[0]?.title).toBe('Ribbon colors')
  expect(ribbonColorScales('group', ranges, { title: '' })[0]?.title).toBe('')
  expect(
    ribbonColorScales(
      'identity',
      { identity: { min: 0, max: 1 } },
      { title: 'Percent identity' },
    )[0]?.title,
  ).toBe('Percent identity')
})

test('hiding the unlabelled rows drops the no-value row', () => {
  const ranges = { group: { labels: ['B1'], colors: {}, missing: true } }
  expect(
    ribbonColorKey('group', ranges, { hideUnlabelled: true }).map(r => r.label),
  ).toEqual(['B1'])
})

describe('the gene key over a stack', () => {
  const field = categoricalField('name')
  const named = (row: number, i: number, name: string) =>
    hit(`r${row}g${i}`, i * 10, i * 10 + 5, field.color(name), name, name)
  const keyOf = (hits: GlyphHit[]) => laneFieldKey(hits, [0, 800], field)
  const labels = (scales: ReturnType<typeof keyOf>) =>
    scales
      .flatMap(s => (s.kind === 'categorical' ? s.entries : []))
      .map(e => e.label)

  test('lists a gene only a mate lane carries', () => {
    const key = stackGeneKey(
      [[named(0, 0, 'GSTT2'), named(0, 1, 'GSTT4')], [named(1, 2, 'GSTT1')]],
      0,
      keyOf,
    )
    expect(labels(key).toSorted()).toEqual(['GSTT1', 'GSTT2', 'GSTT4'])
  })

  test("falls back to the anchor lane's genes where every lane's overflow it", () => {
    const strains = Array.from({ length: 40 }, (_, i) => named(1, i, `g${i}`))
    const key = stackGeneKey(
      [[named(0, 0, 'atpA'), named(0, 1, 'atpB')], strains],
      0,
      keyOf,
    )
    expect(labels(key).toSorted()).toEqual(['atpA', 'atpB'])
  })

  test('falls back to the anchor lane below copy lanes stacked above it', () => {
    const strains = Array.from({ length: 40 }, (_, i) => named(2, i, `g${i}`))
    const key = stackGeneKey(
      [
        [named(0, 0, 'copyA')],
        [named(1, 1, 'atpA'), named(1, 2, 'atpB')],
        strains,
      ],
      1,
      keyOf,
    )
    expect(labels(key).toSorted()).toEqual(['atpA', 'atpB'])
  })
})

test('a jexl color names a gene that carries only an ID by its ID', () => {
  const gene = new SimpleFeature({
    uniqueId: 'g',
    id: 'GSTT2B',
    refName: 'ctgA',
    start: 0,
    end: 1,
  })
  expect(
    laneColorKey(
      [
        {
          x1: 0,
          x2: 10,
          y1: 0,
          y2: 10,
          lane: 'grape',
          feature: gene,
          label: 'GSTT2B',
          fill: { css: '#f00', packed: cssColorToABGR('#f00') },
          locus: { refName: 'ctgA', start: 0, end: 1, name: 'GSTT2B' },
        },
        hit('b', 20, 30, '#0f0', 'GSTT4'),
      ],
      [0, 800],
    ).map(e => e.label),
  ).toEqual(['GSTT2B', 'GSTT4'])
})

test('the one-line key wraps whole entries to a further line only where they overrun the width, and wraps the label of an entry wider than a line', () => {
  const marks = [
    'Same graph node as haplotype above',
    'Same graph node, inverted',
    'Haplotype sequence',
    'Dashed: ends adjacent, no haplotype sequence',
  ]
  expect(keyRowsOf(marks, 1400)).toBe(1)
  expect(keyRowsOf(marks, 400)).toBe(2)
  expect(keyRowsOf(marks, 300)).toBe(3)
  expect(keyRowsOf(['Dashed: ends adjacent, no haplotype sequence'], 120)).toBe(
    3,
  )
})

const CLASS_SCALE = {
  domain: ['core', 'dispensable', 'private'],
  range: ['#b8c4d0', '#e6550d', '#6a51a3'],
}

test('genes and ribbons declare one key only on one field over the same written domain and range', () => {
  const pangene = { field: 'pangene', scale: CLASS_SCALE }
  expect(declaresOneKey(pangene, pangene)).toBe(true)
  expect(
    declaresOneKey(pangene, {
      field: 'pangene',
      scale: { ...CLASS_SCALE, range: ['red', 'blue', 'green'] },
    }),
  ).toBe(false)
  expect(declaresOneKey(pangene, { field: 'pangene', scale: {} })).toBe(false)
  // genes by strand against ribbons on their default strand colors: 1/-1 and
  // same/inverted share a field name and nothing else
  expect(
    declaresOneKey(
      {
        field: 'strand',
        scale: { domain: ['1', '-1'], range: ['red', 'blue'] },
      },
      { field: 'strand', scale: {} },
    ),
  ).toBe(false)
})

test('a merged key takes a value only ribbons draw, in the ribbon domain order, each value once', () => {
  const merged = mergeSharedFieldKey(
    [
      {
        kind: 'categorical',
        id: 'genes',
        title: 'Gene pangene',
        entries: [
          { value: 'private', label: 'private', color: '#6a51a3' },
          {
            value: 'core',
            values: ['core', 'dispensable'],
            label: 'core, dispensable',
            color: '#b8c4d0',
          },
        ],
      },
      {
        kind: 'categorical',
        id: 'ribbons',
        title: 'Ribbon colors',
        domain: CLASS_SCALE.domain,
        entries: [
          { value: 'core', label: 'core', color: '#b8c4d0' },
          { value: 'dispensable', label: 'dispensable', color: '#b8c4d0' },
          { value: 'shell', label: 'shell', color: '#999' },
        ],
      },
    ],
    'pangene',
  )
  expect(merged.map(s => s.id)).toEqual(['genes'])
  const [genes] = merged
  expect(genes?.title).toBe('pangene')
  expect(genes?.kind === 'categorical' ? genes.domain : []).toEqual(
    CLASS_SCALE.domain,
  )
  expect(
    genes?.kind === 'categorical' ? genes.entries.map(e => e.value) : [],
  ).toEqual(['private', 'core', 'shell'])
})

function geneAndRibbonScales(
  genes: CategoricalEntry[],
  ribbons: CategoricalEntry[],
): ColorScale[] {
  return [
    { kind: 'categorical', id: 'genes', title: 'Gene pangene', entries: genes },
    {
      kind: 'categorical',
      id: 'ribbons',
      title: 'Ribbon colors',
      domain: CLASS_SCALE.domain,
      entries: ribbons,
    },
  ]
}

test('a ribbon chip naming a value the genes key keeps its other values, on the row of its color', () => {
  const [merged] = mergeSharedFieldKey(
    geneAndRibbonScales(
      [
        { value: 'core', label: 'core', color: '#b8c4d0' },
        { value: 'dispensable', label: 'dispensable', color: '#e6550d' },
      ],
      [
        {
          value: 'dispensable',
          values: ['dispensable', 'shell'],
          label: 'dispensable, shell',
          color: '#e6550d',
        },
      ],
    ),
    'pangene',
  )
  expect(
    merged?.kind === 'categorical'
      ? merged.entries.map(e => [e.label, e.values ?? [e.value]])
      : [],
  ).toEqual([
    ['core', ['core']],
    ['dispensable, shell', ['dispensable', 'shell']],
  ])
})

test('a value outside the domain dealt one color for genes and another for ribbons keeps both keys', () => {
  const scales = geneAndRibbonScales(
    [
      { value: 'core', label: 'core', color: '#b8c4d0' },
      { value: 'cloud', label: 'cloud', color: '#1b9e77' },
    ],
    [
      { value: 'core', label: 'core', color: '#b8c4d0' },
      { value: 'cloud', label: 'cloud', color: '#d95f02' },
    ],
  )
  expect(mergeSharedFieldKey(scales, 'pangene').map(s => s.id)).toEqual([
    'genes',
    'ribbons',
  ])
})

test('the same color written two ways is one color', () => {
  const scales = geneAndRibbonScales(
    [{ value: 'core', label: 'core', color: '#ff0000' }],
    [{ value: 'core', label: 'core', color: 'rgb(255, 0, 0)' }],
  )
  expect(mergeSharedFieldKey(scales, 'pangene').map(s => s.id)).toEqual([
    'genes',
  ])
})

test('two colors that do not parse are two colors, not one', () => {
  const scales = geneAndRibbonScales(
    [
      { value: 'core', label: 'core', color: 'var(--a)' },
      { value: 'dispensable', label: 'dispensable', color: 'notacolor' },
    ],
    [
      { value: 'core', label: 'core', color: 'notacolor' },
      { value: 'dispensable', label: 'dispensable', color: 'var(--a)' },
    ],
  )
  expect(mergeSharedFieldKey(scales, 'pangene').map(s => s.id)).toEqual([
    'genes',
    'ribbons',
  ])
})

test('the no-value row stays its own row when a value shares its color', () => {
  const [merged] = mergeSharedFieldKey(
    geneAndRibbonScales(
      [{ value: 'core', label: 'core', color: '#afafaf' }],
      [
        { value: 'core', label: 'core', color: '#afafaf' },
        { value: '', label: '(no value)', color: '#afafaf', missing: true },
      ],
    ),
    'pangene',
  )
  expect(
    merged?.kind === 'categorical'
      ? merged.entries.map(e => [e.label, e.missing ?? false])
      : [],
  ).toEqual([
    ['core', false],
    ['(no value)', true],
  ])
})

test('the gene and ribbon no-value rows are one row when one grey, and keep their sections apart when two', () => {
  const genes: ColorScale = {
    kind: 'categorical',
    id: 'genes',
    title: 'Gene group',
    entries: [
      { value: '', label: NO_VALUE_LABEL, color: '#afafaf', missing: true },
    ],
  }
  const ribbonsIn = (invalid?: string) =>
    ribbonColorScales(
      'group',
      { group: { labels: ['B1'], colors: {}, missing: true } },
      { slotColor: RIBBON_GREY, paint: invalid ? { invalid } : {} },
    )
  expect(
    mergeSharedFieldKey([genes, ...ribbonsIn()], 'group').map(s => s.id),
  ).toEqual(['genes', 'ribbons'])
  const [merged] = mergeSharedFieldKey(
    [genes, ...ribbonsIn('#afafaf')],
    'group',
  )
  expect(
    merged?.kind === 'categorical'
      ? merged.entries.filter(e => e.missing).map(e => e.label)
      : [],
  ).toEqual([NO_VALUE_LABEL])
})

test('a gene no-value row that also holds a value keeps that value, so a ribbon color clash on it keeps the sections apart', () => {
  const genes: ColorScale = {
    kind: 'categorical',
    id: 'genes',
    title: 'Gene group',
    entries: [
      {
        value: '',
        values: ['', 'x'],
        label: 'Other',
        color: '#afafaf',
        missing: true,
      },
    ],
  }
  const ribbons = ribbonColorScales(
    'group',
    { group: { labels: ['x'], colors: { x: '#ff0000' }, missing: false } },
    { slotColor: RIBBON_GREY, paint: {} },
  )
  expect(
    mergeSharedFieldKey([genes, ...ribbons], 'group').map(s => s.id),
  ).toEqual(['genes', 'ribbons'])
})

describe('the ribbon key at the ribbons’ opacity', () => {
  const ground = bandGroundColor()
  const genes: ColorScale = {
    kind: 'categorical',
    id: 'genes',
    entries: [{ value: 'a', label: 'a', color: '#ff0000' }],
  }
  const ribbons: ColorScale = {
    kind: 'categorical',
    id: 'ribbons',
    entries: [
      { value: 'INV', label: 'INV', color: '#ff0000' },
      { value: 'mismatch', label: 'Differs', color: 'brown' },
      { value: 'note', label: 'a note' },
    ],
  }
  const ramp: ColorScale = {
    kind: 'ramp',
    id: 'ribbons',
    domain: [0, 1],
    stops: [
      { offset: 0, color: '#ffffff' },
      { offset: 1, color: '#0000ff', opacity: 0.5 },
    ],
  }

  test('blends each chip over the band, leaving the mismatch tile, a note and the gene key as drawn', () => {
    const [geneKey, ribbonKey] = fadedRibbonScales([genes, ribbons], 0.7)
    expect(geneKey).toBe(genes)
    expect(ribbonKey?.kind === 'categorical' && ribbonKey.entries).toEqual([
      {
        value: 'INV',
        label: 'INV',
        color: legendChipColor('#ff0000', 0.7, ground),
      },
      { value: 'mismatch', label: 'Differs', color: 'brown' },
      { value: 'note', label: 'a note' },
    ])
  })

  test("gives a ramp's stops the opacity, over any they carry", () => {
    const [faded] = fadedRibbonScales([ramp], 0.7)
    expect(faded?.kind === 'ramp' && faded.stops.map(s => s.opacity)).toEqual([
      0.7, 0.35,
    ])
  })

  test('floors the opacity where faint ribbons would wash the chips out', () => {
    const [faded] = fadedRibbonScales([ramp], 0.1)
    expect(faded?.kind === 'ramp' && faded.stops[0]?.opacity).toBe(
      LEGEND_CHIP_ALPHA_FLOOR,
    )
  })
})
