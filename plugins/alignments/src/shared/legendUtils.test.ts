import { legendSpecOf } from '@jbrowse/core/ui/colorScale'
import { colord } from '@jbrowse/core/util/colord'

import { bakedColorScale } from '../LinearAlignmentsDisplay/bakedColorScale.ts'
import { undeclaredValueColor } from '../LinearAlignmentsDisplay/colorTagUtils.ts'
import {
  READ_COLOR_CATEGORY_BY_INDEX,
  buildReadColorCategories,
  rgb255,
  rgba255,
} from '../LinearAlignmentsDisplay/colorUtils.ts'
import { makeTestPalette } from '../LinearAlignmentsDisplay/testUtils.ts'
import { qualityRampCss } from '../features/perBaseQuality/colors.ts'
import { arcCategoryColor } from '../shaders/palettes.ts'
import {
  OVERLAP_MATES,
  OVERLAP_SEGMENTS,
} from '../shaders/slang/overlap.consts.generated.ts'
import { FLOORED_EXON_MAX_DARKEN } from '../shaders/slang/read.consts.generated.ts'
import { alignmentsColorEncoding } from './alignmentsColor.ts'
import { basesFilterOf } from './basesFilter.ts'
import { colorSettingOf } from './colorSetting.fixture.ts'
import { sectionOrder } from './groupFeatures.ts'
import {
  arcColorCategoryLabel,
  arcLegendTitle,
  bakedRampScale,
  cigarMarkLegendItems,
  keyedCigarMarks,
  colorRampScales,
  getAlignmentsColorScales,
  getArcLegendItems,
  getReadDisplayLegendItems,
  overlapLegendRows,
  junctionLegend,
  junctionLegendItems,
  WIDENED_EXON_LABEL,
} from './legendUtils.ts'
import { splitFieldForTest } from './splitField.fixture.ts'
import { CHAIN_SUPP_PRESENT } from './types.ts'

import type { BakedColorScale } from '../LinearAlignmentsDisplay/bakedColorScale.ts'
import type { RefNamePosition } from '../LinearAlignmentsDisplay/colorTagUtils.ts'
import type { ReadColorCategory } from '../LinearAlignmentsDisplay/colorUtils.ts'
import type { ArcCategory } from '../shaders/palettes.ts'
import type { OverlapLegendRow } from './legendUtils.ts'
import type { LayerSpec } from './splitField.fixture.ts'
import type { BaseLayer } from './types.ts'
import type { LegendItem } from '@jbrowse/core/ui'
import type { ColorScale, RampScale } from '@jbrowse/core/ui/colorScale'

// A read fill field, or a per-base layer with its settings.
function legendFor(
  field: string | undefined | LayerSpec,
  categories: ReadColorCategory[],
  rest?: {
    detectedModifications?: Map<string, string>
    presentTagValues?: ReadonlySet<string>
    presentModifications?: ReadonlySet<string>
    refNamePosition?: RefNamePosition
    bakedScale?: BakedColorScale
    sectionOrder?: (a: string, b: string) => number
    baseLayer?: BaseLayer
    baseQualityUnavailable?: boolean
  },
) {
  return getReadDisplayLegendItems({
    ...(typeof field === 'object'
      ? splitFieldForTest(field.field, field)
      : splitFieldForTest(field)),
    presentCategories: new Set(categories),
    palette: makeTestPalette(),
    ...rest,
  })
}

function labels(
  field: string | undefined,
  categories: ReadColorCategory[],
  detectedModifications?: Map<string, string>,
) {
  return legendFor(field, categories, { detectedModifications }).map(
    i => i.label,
  )
}

function tagLabels(
  field: `tags.${string}`,
  presentTagValues?: ReadonlySet<string>,
) {
  return legendFor(field, ['tag'], { presentTagValues }).map(i => i.label)
}

describe('getReadDisplayLegendItems', () => {
  test('lists only the buckets present in the reads', () => {
    expect(labels('insertSizeAndOrientation', ['normalInsert'])).toEqual([
      'Normal',
    ])
    expect(
      labels('insertSizeAndOrientation', ['normalInsert', 'longInsert']),
    ).toEqual(['Normal', 'Long insert'])
  })

  test('omits "Unmapped mate" when no such reads are present', () => {
    expect(labels('insertSizeAndOrientation', ['normalInsert'])).not.toContain(
      'Unmapped mate',
    )
    expect(labels('strand', ['fwdStrand'])).toEqual(['Forward strand'])
  })

  test('strand field lists forward/reverse', () => {
    expect(labels('strand', ['fwdStrand', 'revStrand'])).toEqual([
      'Forward strand',
      'Reverse strand',
    ])
  })

  test('insert size and orientation: split segment strands + the normal bucket', () => {
    // fwd/rev come only from split segments here
    expect(
      labels('insertSizeAndOrientation', [
        'fwdStrand',
        'revStrand',
        'normalInsert',
      ]),
    ).toEqual([
      'Split segment (forward strand)',
      'Split segment (reverse strand)',
      'Normal',
    ])
  })

  test('includes "Unmapped mate" only when that bucket occurs', () => {
    expect(
      labels('insertSizeAndOrientation', ['normalInsert', 'unmappedMate']),
    ).toContain('Unmapped mate')
    expect(labels('strand', ['fwdStrand', 'unmappedMate'])).toEqual([
      'Forward strand',
      'Unmapped mate',
    ])
  })

  test('insert size and orientation lists only the buckets seen', () => {
    expect(
      labels('insertSizeAndOrientation', ['normalInsert', 'pairRL']),
    ).toEqual(['RL - Mates point outward', 'Normal'])
  })

  test('the plain fill shows a base-reads swatch plus any cross-cutting buckets', () => {
    // a single "Reads" entry so "Show legend" is never a silent no-op
    expect(labels(undefined, ['plain'])).toEqual(['Reads'])
    // chain mode still surfaces the unmapped-mate bucket after the base swatch
    expect(labels(undefined, ['plain', 'unmappedMate'])).toEqual([
      'Reads',
      'Unmapped mate',
    ])
  })

  test('chain-mode split reads read as split segments under any non-strand field', () => {
    // In linked-reads mode only the split segments pick up a fwd/rev color while
    // ordinary reads stay grey; a fwd/rev bucket here can only be a split, so it
    // names the split segment beside its strand.
    expect(labels(undefined, ['plain', 'fwdStrand', 'revStrand'])).toEqual([
      'Reads',
      'Split segment (forward strand)',
      'Split segment (reverse strand)',
    ])
    // swatches follow CATEGORY_LEGEND order (strand buckets precede insert ones)
    expect(
      labels('insertSizeAndOrientation', ['normalInsert', 'fwdStrand']),
    ).toEqual(['Split segment (forward strand)', 'Normal'])
  })

  // The two per-base fields must never reach that relabeling: a fwd/rev bucket
  // beside their "Read" row keys colors the marks cover. Classified for real
  // rather than from a hand-written set, since the classifier is the half that
  // used to produce them.
  test.each(['baseQuality', 'base'] as const)(
    'an unpaired split read in chain mode keys no segment swatch under %s',
    type => {
      const splitRead = {
        readStrands: Int8Array.of(1),
        readFlags: Uint16Array.of(0),
        readMapqs: Uint8Array.of(60),
        readInsertSizes: Float32Array.of(0),
        readPairOrientations: Uint8Array.of(0),
        readFillColors: Uint32Array.of(0),
        readChainHasSupp: Uint8Array.of(CHAIN_SUPP_PRESENT),
        readInterchrom: Uint8Array.of(0),
      }
      const categories = Array.from(
        buildReadColorCategories(splitRead, type, { unit: 'chain' }),
        idx => READ_COLOR_CATEGORY_BY_INDEX[idx]!,
      )
      expect(categories).toEqual(['plain'])
      expect(legendFor(type, categories).map(i => i.label)).toEqual(
        labels(type, ['plain']),
      )
    },
  )

  // The per-base marks sit on the flat 'plain' body, and 'plain' keys no bucket
  // row, so without an explicit row the grey most of the frame shows had no
  // name — the gap the modification field closed with modFwd/modRev.
  test('per-base fields name the read body under their marks', () => {
    expect(labels('baseQuality', ['plain'])).toEqual(['Read'])
    expect(labels('base', ['plain'])).toEqual(['A', 'C', 'G', 'T', 'N', 'Read'])
    const plainFill = legendFor(undefined, ['plain'])[0]!.color
    for (const type of ['baseQuality', 'base'] as const) {
      const body = legendFor(type, ['plain']).find(i => i.label === 'Read')
      expect(body?.color).toBe(plainFill)
    }
  })

  // An unpaired segment's strand and a paired mate's junction kind are disjoint
  // data in two pairs of colors, so a mixed BAM keys all four in one list, and
  // the wording keeps them apart.
  test('the segment strands and the junction kinds do not read as one vocabulary', () => {
    expect(
      labels('pairOrientation', [
        'fwdStrand',
        'splitInverted',
        'splitSameStrand',
      ]),
    ).toEqual([
      'Split segment (forward strand)',
      'Split paired-end read (inverted)',
      'Split paired-end read (same strand)',
    ])
  })

  // Strand equality is the whole of what splitJunctionKind measures — never
  // order, distance or refName — so a co-linear junction is evidence for a
  // deletion, a tandem duplication, a templated insertion or a same-strand
  // translocation alike, and the swatch must not pick one.
  test('no split label names a variant class', () => {
    const named = labels('pairOrientation', [
      'splitInverted',
      'splitSameStrand',
    ])
    expect(named.join(' ')).not.toMatch(/deletion|duplication|insertion/i)
  })

  test('the plain strand field keeps the plain wording (fwd/rev is its primary key)', () => {
    // Under strand, every read is colored by its own strand, so a fwd/rev bucket
    // is the key itself, not a split-read exception.
    expect(labels('strand', ['fwdStrand', 'revStrand'])).toEqual([
      'Forward strand',
      'Reverse strand',
    ])
  })

  test('first-of-pair-strand names the fragment strand, not the read’s own strand', () => {
    // The color is the strand inferred from the first mate, so a reverse-mapped
    // read1 lands in the "forward" bucket — spell that out.
    expect(labels('firstOfPairStrand', ['fwdStrand', 'revStrand'])).toEqual([
      'First-of-pair forward',
      'First-of-pair reverse',
    ])
  })

  // The read body, under the marks painted on top of it. No read reaches
  // fwd/revStrand under this field: a split segment's strand is the
  // orientation fields' alone, so `fillCategory` decides every read here and
  // it answers modFwd/modRev.
  test('modifications view names the read body after the mod-type key', () => {
    const mods = new Map([['m', 'red']])
    expect(labels('modifications', ['modFwd', 'modRev'], mods)).toEqual([
      '5mC',
      'Read, forward strand',
      'Read, reverse strand',
    ])
    expect(labels('modifications', ['modFwd', 'modRev'], mods)).not.toContain(
      'Split segment (forward strand)',
    )
  })

  test('value tag field lists the values on screen, sorted', () => {
    expect(tagLabels('tags.HP', new Set(['2', '1']))).toEqual(['1', '2'])
    // a numeric tag counts, rather than reading '10' as a word starting in '1'
    expect(tagLabels('tags.HP', new Set(['10', '2', '1']))).toEqual([
      '1',
      '2',
      '10',
    ])
    // numbers by value, then text with its digits by value, as sections stack
    expect(
      tagLabels('tags.RG', new Set(['c10', '10', 'c2', '9.5', '2'])),
    ).toEqual(['2', '9.5', '10', 'c2', 'c10'])
    // empty until reads carrying the tag are laid out
    expect(tagLabels('tags.HP', new Set())).toEqual([])
    expect(tagLabels('tags.HP')).toEqual([])
  })

  test('a facet on the color field orders the key as the sections stack', () => {
    const labelsIn = (order?: (a: string, b: string) => number) =>
      legendFor('tags.HP', ['tag'], {
        presentTagValues: new Set(['1', '2', '']),
        sectionOrder: order,
      }).map(i => i.label)
    expect(labelsIn()).toEqual(['1', '2'])
    expect(labelsIn(sectionOrder('tags.HP', ['2']))).toEqual(['2', '1'])
  })

  test('a facet on a read dimension orders its buckets as the sections stack', () => {
    const labelsIn = (
      field: string,
      categories: ReadColorCategory[],
      order?: (a: string, b: string) => number,
    ) => legendFor(field, categories, { sectionOrder: order }).map(i => i.label)
    const strands: ReadColorCategory[] = ['fwdStrand', 'revStrand']
    expect(labelsIn('strand', strands)).toEqual([
      'Forward strand',
      'Reverse strand',
    ])
    expect(labelsIn('strand', strands, sectionOrder('strand', ['-1']))).toEqual(
      ['Reverse strand', 'Forward strand'],
    )
    expect(
      labelsIn(
        'firstOfPairStrand',
        strands,
        sectionOrder('firstOfPairStrand', ['-1']),
      ),
    ).toEqual(['First-of-pair reverse', 'First-of-pair forward'])
  })

  // The swatch resolves through the same scale the paint path runs per read, so
  // it is the color drawn rather than a second table agreeing with it.
  test('a declared scale keys its own order, ramp and bins in the painted colors', () => {
    const HP = 'tags.HP'
    const ordered = bakedColorScale(
      HP,
      alignmentsColorEncoding(
        colorSettingOf({
          field: 'tags.HP',
          scale: { domain: ['2', '1'], range: ['#ff0000', '#0000ff'] },
        }),
      ),
      undefined,
      undefined,
    )
    expect(
      legendFor(HP, ['tag'], {
        presentTagValues: new Set(['1', '2']),
        bakedScale: ordered,
      }),
    ).toEqual([
      { color: '#ff0000', label: '2' },
      { color: '#0000ff', label: '1' },
    ])

    const NM = 'tags.NM'
    const ramp = bakedColorScale(
      NM,
      alignmentsColorEncoding(
        colorSettingOf({
          field: 'tags.NM',
          scale: { type: 'linear', domainMin: 0, domainMax: 10 },
        }),
      ),
      undefined,
      undefined,
    )
    expect(legendFor(NM, ['tag'], { bakedScale: ramp })).toEqual([])
    const key = bakedRampScale(NM, ramp)!
    expect(key.title).toBe('tags.NM')
    expect(key.domain).toEqual([0, 10])
    expect(key.stops[0]!.color).toBe(ramp.color('0'))
    // both ends pinned, the key still hears where the loaded reads reach
    expect(
      legendSpecOf([bakedRampScale(NM, ramp, [0, 42])!]).sections[0]!.items[0]!
        .gradient,
    ).toMatchObject({ minLabel: '0', maxLabel: '≥10' })
    expect(
      legendSpecOf([bakedRampScale(NM, ramp, [0, 42], ['Exact', 'Divergent'])!])
        .sections[0]!.items[0]!.gradient,
    ).toMatchObject({ minLabel: 'Exact', maxLabel: 'Divergent' })

    const bins = bakedColorScale(
      NM,
      alignmentsColorEncoding(
        colorSettingOf({
          field: 'tags.NM',
          scale: {
            type: 'threshold',
            domain: ['5'],
            range: ['#00ff00', '#ff0000'],
          },
        }),
      ),
      undefined,
      undefined,
    )
    expect(legendFor(NM, ['tag'], { bakedScale: bins })).toEqual([
      { color: '#00ff00', label: 'tags.NM < 5' },
      { color: '#ff0000', label: 'tags.NM ≥ 5' },
    ])
  })

  test('a translucent ramp paints the reads and the key the same opaque colors', () => {
    const NM = 'tags.NM'
    const ramp = bakedColorScale(
      NM,
      alignmentsColorEncoding(
        colorSettingOf({
          field: 'tags.NM',
          scale: {
            type: 'linear',
            scheme: 'juicebox',
            reverse: false,
            domainMin: 0,
            domainMax: 10,
          },
        }),
      ),
      undefined,
      undefined,
    )
    expect(ramp.color('0')).toBe('rgb(255,255,255)')
    expect(ramp.color('10')).toBe('rgb(255,0,0)')
    const { stops } = bakedRampScale(NM, ramp)!
    expect(stops[0]!.color).toBe(ramp.color('0'))
    expect(stops.at(-1)!.color).toBe(ramp.color('10'))
    expect(stops.every(s => s.opacity === 1)).toBe(true)
  })

  test('value tag swatches are the color the reads are painted', () => {
    const items = legendFor('tags.HP', ['tag'], {
      presentTagValues: new Set(['1', '2']),
    })
    expect(items).toEqual([
      { color: undeclaredValueColor('tags.HP')('1'), label: '1' },
      { color: undeclaredValueColor('tags.HP')('2'), label: '2' },
    ])
  })

  // The worker reports the empty string for a read the tag is absent from, so
  // it rides in on `presentTagValues` — and must not become a nameless swatch.
  // `noTagValue` is what keys that neutral, under a name.
  test('the no-value reads do not open a blank row', () => {
    expect(tagLabels('tags.HP', new Set(['1', '']))).toEqual(['1'])
  })

  // The reads take their color from the same position (`refNameColor`), so the
  // swatch column reads down the karyotype instead of putting chr10 above chr2.
  test('chromosome painting lists mate refNames in assembly order', () => {
    const order = new Map([
      ['chr1', 0],
      ['chr2', 1],
      ['chr10', 9],
    ])
    expect(
      legendFor('mateRefName', ['tag'], {
        presentTagValues: new Set(['chr10', 'chr1', 'chr2']),
        refNamePosition: name => order.get(name),
      }).map(i => i.label),
    ).toEqual(['chr1', 'chr2', 'chr10'])
  })

  test('…and puts the names it cannot place after the ones it can', () => {
    const order = new Map([['chr2', 1]])
    expect(
      legendFor('mateRefName', ['tag'], {
        presentTagValues: new Set(['chrUn', 'chrM', 'chr2']),
        refNamePosition: name => order.get(name),
      }).map(i => i.label),
    ).toEqual(['chr2', 'chrM', 'chrUn'])
    // no assembly to ask (still loading) is the same fallback for every name
    expect(
      legendFor('mateRefName', ['tag'], {
        presentTagValues: new Set(['chr10', 'chr2']),
      }).map(i => i.label),
    ).toEqual(['chr2', 'chr10'])
  })

  test('strand-encoding tags (XS/TS/ts) show the strand key, not a value list', () => {
    expect(tagLabels('tags.ts', new Set(['foo']))).not.toContain('foo')
    expect(tagLabels('tags.XS', new Set(['+', '-', '']))).toEqual([
      'Forward strand',
      'Reverse strand',
    ])
  })

  // A tag value that is neither '+' nor '-' packs 0, so the read classifies as
  // `noTagValue` and the tail keys it in the neutral grey, like any untagged read.
  test('a read with no strand tag value is keyed through noTagValue', () => {
    const items = getReadDisplayLegendItems({
      colorField: 'tags.XS',
      presentCategories: new Set<ReadColorCategory>(['tag', 'noTagValue']),
      palette: makeTestPalette({ colorPairLR: [0.5, 0.5, 0.5] }),
      presentTagValues: new Set(['+', '-', '']),
    })
    expect(items.map(i => i.label)).toEqual([
      'Forward strand',
      'Reverse strand',
      'No XS value',
    ])
    expect(items.at(-1)!.color).toBe('rgb(128,128,128)')
  })

  test('a strand tag still keys the cross-cutting buckets it paints', () => {
    // The strand pair is the tag's own key, so it must not be repeated as a
    // split-read swatch — but an unmapped mate still gets its own.
    expect(
      legendFor('tags.XS', ['fwdStrand', 'revStrand', 'unmappedMate'], {
        presentTagValues: new Set(['+', '-']),
      }).map(i => i.label),
    ).toEqual(['Forward strand', 'Reverse strand', 'Unmapped mate'])
  })

  // DNA reads carry no XS, so no read paints a strand color to key.
  test('a strand tag keys only the strands its values paint', () => {
    const labels = (field: string, values: string[]) =>
      legendFor(field, ['noTagValue'], {
        presentTagValues: new Set(values),
      }).map(i => i.label)
    expect(labels('tags.XS', [])).toEqual(['No XS value'])
    expect(labels('tags.XS', ['-'])).toEqual(['Reverse strand', 'No XS value'])
    // ts is relative to the read's strand, so one value paints both
    expect(labels('tags.ts', ['+'])).toEqual([
      'Forward strand',
      'Reverse strand',
      'No ts value',
    ])
  })

  // Reads the tag is absent from paint the neutral fallback, which used to be
  // the one painted color with no legend entry. Named per field, since "no
  // value" means a missing tag under one and a mateless block under the other.
  test('the unvalued bucket is named for the field that produced it', () => {
    expect(
      legendFor('tags.HP', ['tag', 'noTagValue'], {
        presentTagValues: new Set(['1']),
      }).map(i => i.label),
    ).toEqual(['1', 'No HP value'])
    expect(
      legendFor('mateRefName', ['tag', 'noTagValue'], {
        presentTagValues: new Set(['ctgA']),
      }).map(i => i.label),
    ).toEqual(['ctgA', 'No mate'])
  })

  test('the unvalued bucket is omitted when every read resolved a color', () => {
    expect(tagLabels('tags.HP', new Set(['1']))).not.toContain('No HP value')
  })

  // Chromosome painting rides the same CPU-baked color path as tag coloring, so
  // it keys the mate refNames on screen. It listed nothing at all before.
  test('chromosome painting keys each mate refName in view', () => {
    expect(
      legendFor('mateRefName', ['tag'], {
        presentTagValues: new Set(['ctgB', 'ctgA']),
      }),
    ).toEqual([
      {
        color: undeclaredValueColor('mateRefName')('ctgA'),
        label: 'ctgA',
      },
      {
        color: undeclaredValueColor('mateRefName')('ctgB'),
        label: 'ctgB',
      },
    ])
  })

  // The values on screen are the whole list now. They used to be intersected
  // with `colorTagMap`, which only ever grew — cleared when the field changed,
  // never on navigation — so panning to a region whose reads all mate to ctgA
  // still listed ctgB until the narrowing was bolted on.
  test('baked-value swatches are exactly the values on screen', () => {
    expect(
      legendFor('mateRefName', ['tag'], {
        presentTagValues: new Set(['ctgA']),
      }).map(i => i.label),
    ).toEqual(['ctgA'])
    // the empty set is a real state: the field has values, none are drawn
    expect(tagLabels('tags.HP', new Set())).toEqual([])
    // undefined is "the caller can't tell", which keys none
    expect(tagLabels('tags.HP')).toEqual([])
  })

  test('mapping quality lists no rows of its own beside its color bar', () => {
    expect(labels('mapq', [])).toEqual([])
  })

  // 255 is the spec's "unavailable" sentinel; it classifies out of the ramp
  // (readColorCategory) into its own flat-swatch bucket, so it is keyed like
  // every other cross-cutting bucket — present-gated, and named.
  test('MAPQ unavailable is keyed only when reads carry it', () => {
    expect(labels('mapq', ['mapqUnavailable'])).toEqual([
      'MAPQ unavailable (255)',
    ])
  })

  test('base quality unavailable is keyed only when a drawn base carries it', () => {
    const rows = (baseQualityUnavailable: boolean) =>
      legendFor(undefined, ['plain'], {
        baseLayer: { field: 'baseQuality' },
        baseQualityUnavailable,
      })
    expect(rows(false).map(i => i.label)).toEqual(['Read'])
    const [unavailable, read] = rows(true)
    expect(unavailable).toEqual({
      color: rgb255(makeTestPalette().colorPairLR),
      label: 'Base quality unavailable',
    })
    expect(read?.label).toBe('Read')
  })

  test('modifications list visible mod types by friendly name, gating a cross-cutting bucket on presence', () => {
    const mods = new Map([
      ['m', 'red'],
      ['h', 'blue'],
    ])
    expect(labels('modifications', [], mods)).toEqual(['5mC', '5hmC'])
    expect(labels('modifications', ['unmappedMate'], mods)).toEqual([
      '5mC',
      '5hmC',
      'Unmapped mate',
    ])
  })

  test('pseudouridine, called by its ChEBI code, is named', () => {
    expect(labels('modifications', [], new Map([['17802', 'blue']]))).toEqual([
      'pseU',
    ])
  })

  test('a code filter keeps only the listed swatch', () => {
    const mods = new Map([
      ['m', 'red'],
      ['h', 'blue'],
      ['a', 'purple'],
    ])
    expect(
      legendFor(
        {
          field: 'modifications',
          filter: basesFilterOf([{ field: 'code', oneOf: ['a'] }]),
        },
        [],
        { detectedModifications: mods },
      ).map(i => i.label),
    ).toEqual(['6mA'])
  })

  test('the 2-color view keys the methylation states it paints', () => {
    const mods = new Map([
      ['m', 'red'],
      ['h', 'magenta'],
    ])
    const items = legendFor({ field: 'modifications', unmodified: true }, [], {
      detectedModifications: mods,
    })
    expect(items).toEqual([
      { color: '#ff0000', label: '5mC' },
      { color: '#ff00ff', label: '5hmC' },
      { color: '#0000ff', label: 'Unmethylated' },
    ])
  })

  // Bisulfite is reference-based and parses no MM/ML tags, so the detected-types
  // map is ALWAYS empty for it — the real shape of a bisulfite track. Gating its
  // swatches on that map dropped the red 5mC key entirely.
  test('bisulfite keys the methylated state it paints, with no MM types detected', () => {
    // unmodified is off by default in every mode, so a default bisulfite track
    // paints methylated (red) only, and must not key a blue swatch it never
    // draws.
    expect(labels('bisulfite', [], new Map())).toEqual(['5mC'])
  })

  test('bisulfite keys the unmethylated swatch once it paints unmodified calls', () => {
    expect(
      legendFor({ field: 'bisulfite', unmodified: true }, [], {
        detectedModifications: new Map(),
      }).map(i => i.label),
    ).toEqual(['5mC', 'Unmethylated'])
  })

  // Two-color over a non-cytosine mod paints blue low-probability calls
  // (extract.ts), so the legend keys that blue beside 6mA.
  test('two-color over a non-cytosine mod alone keys no blue swatch', () => {
    const mods = new Map([['a', 'purple']])
    expect(
      legendFor({ field: 'modifications', unmodified: true }, [], {
        detectedModifications: mods,
      }).map(i => i.label),
    ).toEqual(['6mA'])
  })

  // `detectedModifications` takes each region's types as that region's fetch
  // lands and is never cleared, so on its own it keyed every type the track had
  // ever seen — pan off the one locus carrying 6mA calls and the box still
  // named 6mA over reads drawing none. The twin of the tag-value narrowing.
  test('modification swatches are narrowed to the types drawn on screen', () => {
    const mods = new Map([
      ['m', 'red'],
      ['a', 'purple'],
    ])
    expect(
      legendFor({ field: 'modifications' }, [], {
        detectedModifications: mods,
        presentModifications: new Set(['m']),
      }).map(i => i.label),
    ).toEqual(['5mC'])
    // the empty set is a real state: the field is on and no marks are drawn
    expect(
      legendFor({ field: 'modifications' }, [], {
        detectedModifications: mods,
        presentModifications: new Set(),
      }),
    ).toEqual([])
    // undefined is "the caller can't tell" and leaves the detected list alone
    expect(labels('modifications', [], mods)).toEqual(['5mC', '6mA'])
  })

  // Bisulfite parses no tags, so it is keyed before the presence filter can see
  // it — the marks all carry 'm' while `detectedModifications` stays empty, and
  // narrowing on a set built from one of those would drop the only swatch.
  test('bisulfite keys its state whatever the presence filter says', () => {
    expect(
      legendFor({ field: 'bisulfite' }, [], {
        detectedModifications: new Map(),
        presentModifications: new Set(),
      }).map(i => i.label),
    ).toEqual(['5mC'])
  })

  // The map is filled in RPC-resolution order, so listing it as-is let two
  // renders of one view disagree about which row came first.
  test('mod-type rows are ordered by the table, not by discovery', () => {
    const order = (entries: [string, string][]) =>
      labels('modifications', [], new Map(entries))
    expect(
      order([
        ['a', 'purple'],
        ['h', 'blue'],
        ['m', 'red'],
      ]),
    ).toEqual(['5mC', '5hmC', '6mA'])
    expect(
      order([
        ['m', 'red'],
        ['a', 'purple'],
        ['h', 'blue'],
      ]),
    ).toEqual(['5mC', '5hmC', '6mA'])
  })

  test('fill-unmarked view omits the 5hmC swatch when only 5mC was detected', () => {
    const mods = new Map([['m', 'red']])
    expect(
      legendFor({ field: 'modifications', unmodified: true }, [], {
        detectedModifications: mods,
      }).map(i => i.label),
    ).toEqual(['5mC', 'Unmethylated'])
  })

  test('swatch colors come from the live palette when provided', () => {
    const palette = makeTestPalette({
      colorFwdStrand: [0, 0, 1],
      colorUnmappedMate: [0, 1, 0],
    })
    const items = getReadDisplayLegendItems({
      colorField: 'strand',
      presentCategories: new Set<ReadColorCategory>([
        'fwdStrand',
        'unmappedMate',
      ]),
      palette,
    })
    expect(items).toEqual([
      { color: 'rgb(0,0,255)', label: 'Forward strand' },
      { color: 'rgb(0,255,0)', label: 'Unmapped mate' },
    ])
  })
})

// The arc colors are their own vocabulary — a track colored by strand still
// draws insert-size-colored arcs — so they key a separate section rather than
// merging into the read swatches, where the arcs' neutral slot would land
// beside an identically-colored read swatch.
describe('getArcLegendItems', () => {
  test('keys only the arc color slots plotted, in table order', () => {
    expect(
      getArcLegendItems(
        new Set<ArcCategory>(['splitInvLL', 'longInsert']),
        makeTestPalette(),
      ).map(i => i.label),
      // …and in the connections' own words, not the read fills': a split
      // connection names its junction class, paired or not.
    ).toEqual(['Long insert', 'Split read (inversion, LL-type)'])
    expect(getArcLegendItems(new Set(), makeTestPalette())).toEqual([])
  })

  // The color says only that a connection crosses chromosomes, so its row
  // names that whether a split read or a mate pair stands behind it.
  test('names interchromosomal marks one way, whatever evidence draws them', () => {
    expect(
      getArcLegendItems(
        new Set<ArcCategory>(['interchrom']),
        makeTestPalette(),
      ).map(i => i.label),
    ).toEqual(['Inter-chromosomal'])
  })

  // The arc hover names the bucket under the cursor; it has to say what the
  // swatch the reader looks up says, which the read table's wording did not.
  test('an arc hover names each bucket as the arc key does', () => {
    const buckets: ArcCategory[] = [
      'splitInvLL',
      'splitForward',
      'interchrom',
      'longInsert',
      'pairRL',
    ]
    expect(buckets.map(c => arcColorCategoryLabel(c))).toEqual(
      buckets.map(
        c => getArcLegendItems(new Set([c]), makeTestPalette())[0]!.label,
      ),
    )
  })

  // Short insert used to be the one bucket the reads and the arcs painted in
  // DIFFERENT colors — a pale #ffc0cb fill against the saturated pink the curves
  // needed to stay visible — so the arc key overrode the swatch and the merge
  // grew a second swatch for it. The fill is now that same saturated pink, so it
  // keys like every other bucket, in one color.
  test('short insert keys one color', () => {
    expect(
      getArcLegendItems(
        new Set<ArcCategory>(['shortInsert']),
        makeTestPalette({ colorShortInsert: [1, 0, 0.5] }),
      ).map(i => i.color),
    ).toEqual(['rgb(255,0,128)'])
  })

  // An arc bucket is keyed by its color and its wording, in one plain box.
  test('keys arc colors as plain swatches', () => {
    expect(
      getArcLegendItems(
        new Set<ArcCategory>(['longInsert']),
        makeTestPalette(),
      ),
    ).toEqual([{ color: expect.any(String), label: 'Long insert' }])
  })

  test('takes no per-field rewording — an arc never produces a strand bucket', () => {
    // under a read field these two would read as "Split read (forward/reverse)"
    expect(
      getArcLegendItems(
        new Set<ArcCategory>(['fwdStrand', 'revStrand']),
        makeTestPalette(),
      ).map(i => i.label),
    ).toEqual(['Forward strand', 'Reverse strand'])
  })
})

describe('colorRampScales', () => {
  const noExtents = {
    bakedScale: undefined,
    linearFieldExtent: undefined,
    baseQualityExtent: undefined,
  }
  const mapqRamp = bakedColorScale(
    'mapq',
    {
      field: 'mapq',
      scale: 'linear',
      scheme: 'cividis',
      domainMin: 0,
      domainMax: 60,
      reverse: false,
    },
    undefined,
    undefined,
  )
  const rgbOf = (css: string) => {
    const { r, g, b } = colord(css).toRgb()
    return [r, g, b]
  }
  const bar = (scale: RampScale) => legendSpecOf([scale]).sections[0]!.items[0]!

  test('a linear MAPQ keys a color bar from the scale the reads bake through', () => {
    const [mapq, ...rest] = colorRampScales({
      ...noExtents,
      colorField: 'mapq',
      baseLayer: undefined,
      bakedScale: mapqRamp,
      linearFieldExtent: [0, 70],
    })
    expect(rest).toEqual([])
    expect(mapq).toMatchObject({ title: 'Mapping quality', domain: [0, 60] })
    expect(rgbOf(mapq!.stops[0]!.color)).toEqual(rgbOf(mapqRamp.color('0')!))
    expect(rgbOf(mapq!.stops.at(-1)!.color)).toEqual(
      rgbOf(mapqRamp.color('60')!),
    )
    expect(bar(mapq!)).toMatchObject({
      label: 'Mapping quality',
      gradient: { minLabel: '0', maxLabel: '≥60' },
    })
  })

  test('the default MAPQ bins key no color bar', () => {
    expect(
      colorRampScales({
        ...noExtents,
        colorField: 'mapq',
        baseLayer: undefined,
      }),
    ).toEqual([])
  })

  test('base quality keys a color bar from the table the cells paint, ahead of the read fill', () => {
    const [baseQuality, mapq] = colorRampScales({
      ...noExtents,
      colorField: 'mapq',
      baseLayer: { field: 'baseQuality' },
      bakedScale: mapqRamp,
      baseQualityExtent: [2, 38],
    })
    expect(baseQuality).toMatchObject({
      title: 'Base quality',
      domain: [0, 40],
    })
    expect(mapq?.title).toBe('Mapping quality')
    expect(rgbOf(baseQuality!.stops[0]!.color)).toEqual(
      rgbOf(qualityRampCss[0]!),
    )
    expect(rgbOf(baseQuality!.stops.at(-1)!.color)).toEqual(
      rgbOf(qualityRampCss[40]!),
    )
    expect(bar(baseQuality!).gradient).toMatchObject({
      minLabel: '0',
      maxLabel: '40',
    })
  })

  test('base quality keys no color bar while no base in view has a score', () => {
    expect(
      colorRampScales({
        ...noExtents,
        colorField: undefined,
        baseLayer: { field: 'baseQuality' },
      }),
    ).toEqual([])
  })

  test('the plain fill and a letter layer key no color bar', () => {
    expect(
      colorRampScales({
        ...noExtents,
        colorField: undefined,
        baseLayer: { field: 'base' },
      }),
    ).toEqual([])
  })
})

// Reads and arcs are one vocabulary or two, and the box has to say which. The
// overlapping case is the default one: reads by orientation under
// insert-size-and-orientation arcs share every orientation bucket.
describe('getAlignmentsColorScales', () => {
  const model = (reads: LegendItem[], arcs: LegendItem[]) => ({
    legendItems: () => reads,
    arcLegendTitle: 'Arc colors',
    arcLegendItems: () => arcs,
    junctionLegend: { strands: [], rows: [] },
  })
  const entries = (scale: ColorScale | undefined) =>
    scale?.kind === 'categorical' ? scale.entries : []
  const shown = (scales: ReturnType<typeof getAlignmentsColorScales>) =>
    scales
      .filter(s => s.kind === 'categorical' && s.entries.length > 0)
      .map(s => [
        s.title,
        s.kind === 'categorical' ? s.entries.map(i => i.label) : [],
      ])

  test('a linear read fill keys as a ramp ahead of the read buckets', () => {
    const readRamp = {
      kind: 'ramp' as const,
      id: 'reads-ramp',
      title: 'tags.NM',
      domain: [0, 10] as [number, number],
      stops: [
        { offset: 0, color: 'rgb(0,0,0)' },
        { offset: 1, color: 'rgb(255,0,0)' },
      ],
    }
    const scales = getAlignmentsColorScales({
      ...model([{ color: '#f0f', label: 'Supplementary' }], []),
      ramps: [readRamp],
    })
    expect(scales[0]).toBe(readRamp)
    expect(entries(scales[1]).map(e => e.label)).toEqual(['Supplementary'])
  })

  test('a plain fill row goes when another section keys something', () => {
    const plain = { color: '#ccc', label: 'Reads' }
    const interchrom = { color: '#a52', label: 'Inter-chromosomal' }
    const plainModel = (reads: LegendItem[], arcs: LegendItem[]) => ({
      ...model(reads, arcs),
      plainFill: true,
    })
    expect(
      shown(getAlignmentsColorScales(plainModel([plain], [interchrom]))),
    ).toEqual([['Arc colors', ['Inter-chromosomal']]])
    expect(shown(getAlignmentsColorScales(plainModel([plain], [])))).toEqual([
      ['Read colors', ['Reads']],
    ])
    const overlap = { color: '#555', label: 'Split segments overlap here' }
    expect(
      shown(
        getAlignmentsColorScales(plainModel([plain, overlap], [interchrom])),
      ),
    ).toEqual([
      ['Read colors', ['Reads', 'Split segments overlap here']],
      ['Arc colors', ['Inter-chromosomal']],
    ])
    // a field's lone row stays, though it is named like the plain one
    expect(
      shown(getAlignmentsColorScales(model([plain], [interchrom]))),
    ).toEqual([
      ['Read colors', ['Reads']],
      ['Arc colors', ['Inter-chromosomal']],
    ])
  })

  test('connections all in the plain read color key nothing of their own', () => {
    const plain = { color: '#d3d3d3', label: 'Reads' }
    const overlap = { color: '#b4b4b4', label: 'Mates overlap here' }
    const normal = { color: '#d3d3d3', label: 'Normal (155–928 bp)' }
    const long = { color: '#f00', label: 'Long insert' }
    const plainModel = (arcs: LegendItem[]) => ({
      ...model([plain, overlap], arcs),
      arcLegendTitle: 'Connector colors',
      plainFill: true,
    })
    expect(shown(getAlignmentsColorScales(plainModel([normal])))).toEqual([
      ['Read colors', ['Reads', 'Mates overlap here']],
    ])
    // beside a category, the normal grey is a contrast and keeps its row
    expect(shown(getAlignmentsColorScales(plainModel([normal, long])))).toEqual(
      [
        [
          'Read and connector colors',
          ['Reads', 'Mates overlap here', 'Normal (155–928 bp)', 'Long insert'],
        ],
      ],
    )
    // a field's reads keep the rule out, plain-looking or not
    expect(
      shown(getAlignmentsColorScales(model([plain, overlap], [normal]))),
    ).toEqual([
      [
        'Read and arc colors',
        ['Reads', 'Mates overlap here', 'Normal (155–928 bp)'],
      ],
    ])
  })

  test('an insertion split row joins the short insert row', () => {
    const split = { color: 'teal', label: 'Split read (insertion)' }
    expect(
      shown(
        getAlignmentsColorScales(
          model([{ color: 'teal', label: 'Short insert' }], [split]),
        ),
      ),
    ).toEqual([['Read and arc colors', ['Short insert or insertion split']]])
    expect(arcColorCategoryLabel('splitInsertion')).toBe(
      'Split read (insertion)',
    )
  })

  test('a duplication split arc joins its split mates row and stays apart from the RL pairs', () => {
    const split = { color: 'red', label: 'Split read (duplication-type)' }
    expect(
      shown(
        getAlignmentsColorScales(
          model(
            [
              { color: 'blue', label: 'RL - Mates point outward' },
              { color: 'red', label: 'Split paired-end read (RL-type)' },
            ],
            [split],
          ),
        ),
      ),
    ).toEqual([
      [
        'Read and arc colors',
        ['RL - Mates point outward', 'Duplication-type split read'],
      ],
    ])
    // alone, or beside the pairs only, it keeps its own row
    expect(shown(getAlignmentsColorScales(model([], [split])))).toEqual([
      ['Arc colors', ['Split read (duplication-type)']],
    ])
    expect(
      shown(
        getAlignmentsColorScales(
          model(
            [],
            [{ color: 'blue', label: 'RL - Mates point outward' }, split],
          ),
        ),
      ),
    ).toEqual([
      [
        'Arc colors',
        ['RL - Mates point outward', 'Split read (duplication-type)'],
      ],
    ])
  })

  // A chain under an orientation field paints a same-strand split mate gold,
  // and a deletion-type junction over it is the same gold.
  test('the deletion-type split row joins the same-strand split read row', () => {
    expect(
      shown(
        getAlignmentsColorScales(
          model(
            [{ color: 'gold', label: 'Split paired-end read (same strand)' }],
            [{ color: 'gold', label: 'Split read (deletion-type)' }],
          ),
        ),
      ),
    ).toEqual([['Read and arc colors', ['Same-strand or deletion-type split']]])
  })

  test('with the band off, the connection colors head as the connectors', () => {
    const scales = getAlignmentsColorScales({
      ...model(
        [{ color: 'teal', label: 'RL - Mates point outward' }],
        [{ color: 'teal', label: 'RL - Mates point outward' }],
      ),
      arcLegendTitle: arcLegendTitle('off'),
    })
    expect(shown(scales)).toEqual([
      ['Read and connector colors', ['RL - Mates point outward']],
    ])
    expect(arcLegendTitle('link')).toBe('Arc colors')
    expect(arcLegendTitle('rule')).toBe('Read cloud colors')
  })

  test('merges reads and arcs into one list when they share a color', () => {
    expect(
      shown(
        getAlignmentsColorScales(
          model(
            [
              { color: '#aaa', label: 'LR - Normal pair orientation' },
              { color: '#0a0', label: 'LL - Both mates forward strand' },
            ],
            [
              { color: '#aaa', label: 'Normal' },
              { color: '#0a0', label: 'LL - Both mates forward strand' },
              { color: '#f00', label: 'Long insert' },
            ],
          ),
        ),
      ),
    ).toEqual([
      [
        'Read and arc colors',
        [
          'LR - Normal pair orientation',
          'LL - Both mates forward strand',
          'Normal',
          'Long insert',
        ],
      ],
    ])
  })

  // The palette paints one grey for a read with no HP value and for a normal
  // arc. Folding by color keyed the normal arcs "No HP value"; each meaning
  // keeps its row, in the one merged box.
  test('a color two buckets share keeps a row per meaning', () => {
    const [[title, labels]] = shown(
      getAlignmentsColorScales(
        model(
          [
            { color: '#aaa', label: 'No HP value' },
            { color: '#f0f', label: 'Supplementary/split' },
          ],
          [
            { color: '#aaa', label: 'Normal' },
            { color: '#f00', label: 'Long insert' },
          ],
        ),
      ),
    ) as [[string, string[]]]
    expect(title).toBe('Read and arc colors')
    expect(labels).toEqual([
      'No HP value',
      'Supplementary/split',
      'Normal',
      'Long insert',
    ])
  })

  // Short insert is the one bucket the two vocabularies paint differently (pale
  // read fill vs. saturated arc stroke), so a color-only rule lists it twice.
  test('keys a label once, in the reads own color', () => {
    const [[, items]] = shown(
      getAlignmentsColorScales(
        model(
          [
            { color: '#aaa', label: 'LR - Normal pair orientation' },
            { color: '#ffc0cb', label: 'Short insert' },
          ],
          [
            { color: '#aaa', label: 'Normal' },
            { color: '#ff3a8c', label: 'Short insert' },
          ],
        ),
      ),
    ) as [[string, string[]]]
    expect(items).toEqual([
      'LR - Normal pair orientation',
      'Short insert',
      'Normal',
    ])
  })

  // …and the arc's color is not thrown away to achieve that. The pale fill is
  // genuinely not the color the curve is stroked in, so a box claiming to name
  // every color drawn has to carry both marks on the row.
  test('a shared label keeps both swatches rather than dropping a drawn color', () => {
    // the shared grey is what merges the two sections at all; short insert is
    // the bucket inside the merged list whose two colors disagree
    const [reads] = getAlignmentsColorScales(
      model(
        [
          { color: '#aaa', label: 'LR - Normal pair orientation' },
          { color: '#ffc0cb', label: 'Short insert' },
        ],
        [
          { color: '#aaa', label: 'Normal' },
          { color: '#ff3a8c', label: 'Short insert' },
        ],
      ),
    )
    expect(entries(reads)[1]).toEqual({
      value: 'Short insert',
      color: '#ffc0cb',
      label: 'Short insert',
      swatches: [{ color: '#ffc0cb' }, { color: '#ff3a8c' }],
    })
  })

  // The merge is about what a color means in the OTHER vocabulary, so two read
  // rows sharing a palette entry are two meanings and stay two rows — pairLR,
  // normalInsert, noTagValue, noOrientation and mapqUnavailable all paint colorPairLR.
  // Fed the concatenation, the same rules dropped the second row.
  test('two read rows in one color are two meanings, not one', () => {
    const [reads] = getAlignmentsColorScales(
      model(
        [
          { color: '#ccc', label: 'No orientation' },
          { color: '#ccc', label: 'MAPQ unavailable (255)' },
          { color: '#0a0', label: 'LL - Both mates forward strand' },
        ],
        // shares LL, so the merge path is the one under test
        [{ color: '#0a0', label: 'LL - Both mates forward strand' }],
      ),
    )
    expect(entries(reads).map(i => i.label)).toEqual([
      'No orientation',
      'MAPQ unavailable (255)',
      'LL - Both mates forward strand',
    ])
  })

  // The mirror case stays one swatch: same color AND same meaning is one row,
  // and a column of doubled greys is noise, not information.
  test('a shared color stays a single swatch', () => {
    const [reads] = getAlignmentsColorScales(
      model(
        [{ color: '#aaa', label: 'LR - Normal pair orientation' }],
        [{ color: '#aaa', label: 'Normal' }],
      ),
    )
    expect(entries(reads)[0]!.swatches).toBeUndefined()
  })

  test('keeps them apart when the two vocabularies share nothing', () => {
    expect(
      shown(
        getAlignmentsColorScales(
          model(
            [{ color: '#e00', label: '5mC' }],
            [{ color: '#f00', label: 'Long insert' }],
          ),
        ),
      ),
    ).toEqual([
      ['Read colors', ['5mC']],
      ['Arc colors', ['Long insert']],
    ])
  })
})

// The rows that name the overlap mark. Their shape is the argument: chain mode
// paints one color per kind that is no read category, collapsed rows tint
// whatever is underneath. What the cases below are really pinning is that the swatch is
// SHARED with the ink rather than derived from it — the form this replaced
// computed "the LR grey darkened by OVERLAP_ALPHA" and so kept describing a
// black-over-grey tint after the pass had been changed to paint something else.
describe('the overlap rows', () => {
  const items = (overlaps?: readonly OverlapLegendRow[]) =>
    getReadDisplayLegendItems({
      colorField: undefined,
      presentCategories: new Set<ReadColorCategory>(['normalInsert']),
      palette: makeTestPalette({
        colorPairLR: [1, 1, 1],
        colorOverlap: [0.2, 0.2, 0.2],
        colorMateOverlap: [0.6, 0.6, 0.6],
        colorOverlapTint: [0, 0, 1],
      }),
      overlaps,
    })

  test('are absent when the pass is not drawing one', () => {
    expect(items().some(i => /overlap/i.test(i.label))).toBe(false)
    expect(items([]).some(i => /overlap/i.test(i.label))).toBe(false)
  })

  test('a split-segment overlap names the strong neutral the pass fills with', () => {
    expect(items(['segments']).at(-1)).toEqual({
      color: 'rgb(51,51,51)',
      label: 'Split segments overlap here',
    })
  })

  test('a mate overlap names the faint neutral, under its own label', () => {
    expect(items(['mates']).at(-1)).toEqual({
      color: 'rgb(153,153,153)',
      label: 'Mates overlap here',
    })
  })

  test('a chain drawing both kinds keys both, each in its own color', () => {
    expect(items(['segments', 'mates']).slice(-2)).toEqual([
      { color: 'rgb(51,51,51)', label: 'Split segments overlap here' },
      { color: 'rgb(153,153,153)', label: 'Mates overlap here' },
    ])
  })

  test('collapsed rows name a modifier, in two swatches', () => {
    const row = items(['collapsed']).at(-1)!
    expect(row.color).toBeUndefined()
    // the read color, then that color 0.4 of the way to `colorOverlapTint` —
    // the pass's own tint, not black, and opaque because a legend swatch is one
    // `fill` for the SVG export too
    expect(row.swatches).toEqual([
      { color: 'rgb(255,255,255)' },
      { color: 'rgb(153,153,255)' },
    ])
    expect(row.label).toBe('Overlapping reads (tint = depth)')
  })

  test('sit last, after the colors they modify', () => {
    expect(items(['segments', 'mates'])).toHaveLength(items().length + 2)
  })
})

describe('overlapLegendRows', () => {
  test('a chain keys each kind drawn, segments first', () => {
    expect(
      overlapLegendRows(true, new Set([OVERLAP_MATES, OVERLAP_SEGMENTS])),
    ).toEqual(['segments', 'mates'])
    expect(overlapLegendRows(true, new Set([OVERLAP_MATES]))).toEqual(['mates'])
    expect(overlapLegendRows(true, new Set([OVERLAP_SEGMENTS]))).toEqual([
      'segments',
    ])
  })

  test('collapsed rows key one tint whatever the kinds', () => {
    expect(overlapLegendRows(false, new Set([OVERLAP_SEGMENTS]))).toEqual([
      'collapsed',
    ])
  })

  test('nothing drawn keys nothing', () => {
    expect(overlapLegendRows(true, new Set())).toEqual([])
    expect(overlapLegendRows(false, new Set())).toEqual([])
  })
})

// The fill view draws a read's non-cytosine types too — the cytosine walk claims
// 5mC/5hmC and the MM/ML paint draws the rest, so a Fiber-seq read shows 6mA
// marks here. Keying only the two methylation states left those unexplained.
describe('the fill view keys the types drawn beside the methylation states', () => {
  const fiberseq = new Map([
    ['m', 'rgb(255,0,0)'],
    ['a', 'rgb(51,0,111)'],
  ])

  test('a non-cytosine type is keyed after them, in its by-type color', () => {
    const items = legendFor({ field: 'modifications', unmodified: true }, [], {
      detectedModifications: fiberseq,
    })
    expect(items.map(i => i.label)).toEqual(['5mC', '6mA', 'Unmethylated'])
    // the mark's own color: extractModifications packs a 6mA call through
    // getColorForModification, which is where this swatch comes from too
    expect(items.find(i => i.label === '6mA')?.color).toBe('rgb(51,0,111)')
  })

  // extract.ts draws the non-cytosine remainder as by type, so blue is only
  // ever an unmethylated cytosine, beside 6mA or not.
  test('the blue swatch is Unmethylated whatever else is drawn', () => {
    const labels = (detected: Map<string, string>) =>
      legendFor({ field: 'modifications', unmodified: true }, [], {
        detectedModifications: detected,
      }).map(i => i.label)
    expect(labels(fiberseq).at(-1)).toBe('Unmethylated')
    expect(labels(new Map([['m', 'rgb(255,0,0)']])).at(-1)).toBe('Unmethylated')
    expect(
      labels(
        new Map([
          ['m', 'rgb(255,0,0)'],
          ['h', 'rgb(255,0,255)'],
        ]),
      ).at(-1),
    ).toBe('Unmethylated')
  })

  test('the type filter still removes it', () => {
    expect(
      legendFor(
        {
          field: 'modifications',
          unmodified: true,
          filter: basesFilterOf([{ field: 'code', oneOf: ['m'] }]),
        },
        [],
        { detectedModifications: fiberseq },
      ).map(i => i.label),
    ).toEqual(['5mC', 'Unmethylated'])
  })

  // Bisulfite parses no tags at all, so it has no such remainder to key and
  // answers before this branch.
  test('bisulfite is unaffected', () => {
    expect(
      legendFor({ field: 'bisulfite' }, [], {
        detectedModifications: new Map([['a', 'rgb(51,0,111)']]),
      }).map(i => i.label),
    ).toEqual(['5mC'])
  })
})

describe('junctionLegendItems', () => {
  test('keys the junction strands drawn, in strand order', () => {
    expect(
      junctionLegendItems(
        junctionLegend(new Set([0, 1]), makeTestPalette(), new Set()),
      ).map(i => i.label),
    ).toEqual(['Forward transcript strand', 'Transcript strand unknown'])
  })

  test('keys each strand in the color the palette paints its arcs', () => {
    const palette = makeTestPalette({
      colorFwdStrand: [1, 0, 0],
      colorRevStrand: [0, 0, 1],
      colorPairLR: [0.5, 0.5, 0.5],
    })
    expect(
      junctionLegendItems(
        junctionLegend(new Set([1, -1, 0]), palette, new Set()),
      ),
    ).toEqual([
      { color: '#ff0000', label: 'Forward transcript strand' },
      { color: '#0000ff', label: 'Reverse transcript strand' },
      { color: '#808080', label: 'Transcript strand unknown' },
    ])
  })

  test('keys each split class drawn in its read arc color, by its junction name', () => {
    const palette = makeTestPalette()
    const items = junctionLegendItems(
      junctionLegend(
        new Set([1]),
        palette,
        new Set(['splitBack', 'splitForward']),
      ),
    )
    const arcRows = getArcLegendItems(
      new Set(['splitForward', 'splitBack']),
      palette,
    )
    expect(items.map(i => i.label)).toEqual([
      'Forward transcript strand',
      'Split junction (deletion-type)',
      'Split junction (duplication-type)',
    ])
    expect(items.slice(1).map(i => i.color)).toEqual(arcRows.map(i => i.color))
  })

  test.each([
    [['gapDeletion'], 'Deletion (gapped reads)'],
    [['splitForward'], 'Split junction (deletion-type)'],
    [['gapDeletion', 'splitForward'], 'Deletion (gapped and split reads)'],
  ] as const)('keys the deletion color once for %j, as %s', (kinds, label) => {
    const palette = makeTestPalette()
    expect(
      junctionLegendItems(junctionLegend(new Set(), palette, new Set(kinds))),
    ).toEqual([
      { color: rgb255(arcCategoryColor(palette, 'splitForward')), label },
    ])
  })
})

describe('a split read joining two chromosomes', () => {
  const palette = makeTestPalette({
    readCategoryColors: { interchrom: [0.55, 0.27, 0.07] },
  })
  const junctions = junctionLegend(
    new Set(),
    palette,
    new Set(['splitInterchrom', 'splitForward']),
  )
  const interchrom = rgb255(arcCategoryColor(palette, 'interchrom'))
  const keyed = (arcs: LegendItem[]) =>
    getAlignmentsColorScales({
      legendItems: () => [],
      arcLegendTitle: 'Arc colors',
      arcLegendItems: () => arcs,
      junctionLegend: junctions,
    }).flatMap(s =>
      s.kind === 'categorical'
        ? s.entries.map(e => [s.id, e.label, e.color])
        : [],
    )

  test('keys its row in the inter-chromosomal color, after the classes within one', () => {
    expect(junctionLegendItems(junctions)).toEqual([
      {
        color: rgb255(arcCategoryColor(palette, 'splitForward')),
        label: 'Split junction (deletion-type)',
      },
      { color: interchrom, label: 'Split junction (inter-chromosomal)' },
    ])
  })

  test('folds into the read arcs’ inter-chromosomal row where they key one', () => {
    const arcs = getArcLegendItems(new Set(['interchrom']), palette)
    const rows = keyed(arcs).filter(([, , color]) => color === interchrom)
    expect(rows).toEqual([['arcs', arcs[0]!.label, interchrom]])
  })
})

describe('the junctions section', () => {
  const palette = makeTestPalette({
    readCategoryColors: {
      normalInsert: [0.6, 0.6, 0.6],
      pairRL: [0, 0.5, 0.5],
      splitDuplication: [0.4, 0.8, 0.8],
      splitSameStrand: [0.9, 0.7, 0],
    },
  })
  const junctions = junctionLegend(
    new Set([-1]),
    palette,
    new Set(['splitBack', 'splitForward']),
  )
  const scalesWith = (arcs: LegendItem[], junctionLegend = junctions) =>
    getAlignmentsColorScales({
      legendItems: () => [],
      arcLegendTitle: 'Arc colors',
      arcLegendItems: () => arcs,
      junctionLegend,
    })
  const rows = (scales: ColorScale[], id: string) => {
    const scale = scales.find(s => s.id === id)
    return scale?.kind === 'categorical'
      ? scale.entries.map(e => [e.label, e.color])
      : []
  }

  test('is headed as the menu names the band, with or without split junctions', () => {
    expect(scalesWith([]).find(s => s.id === 'junctions')?.title).toBe(
      'Aggregate arcs',
    )
    const strandsOnly = getAlignmentsColorScales({
      legendItems: () => [],
      arcLegendTitle: 'Arc colors',
      arcLegendItems: () => [],
      junctionLegend: junctionLegend(
        new Set([-1]),
        makeTestPalette(),
        new Set(),
      ),
    })
    expect(strandsOnly.find(s => s.id === 'junctions')).toMatchObject({
      id: 'junctions',
      title: 'Aggregate arcs',
      entries: [{ label: 'Reverse transcript strand' }],
    })
  })

  test('keys every split class itself while the read arcs are off', () => {
    expect(rows(scalesWith([]), 'junctions').map(([label]) => label)).toEqual([
      'Reverse transcript strand',
      'Split junction (deletion-type)',
      'Split junction (duplication-type)',
    ])
  })

  test('adds no row of a color the read arcs key already', () => {
    const arcs = getArcLegendItems(
      new Set(['pairRL', 'splitBack', 'splitForward']),
      palette,
    )
    const scales = scalesWith(arcs)
    const back = junctions.rows.find(r => r.kinds.includes('splitBack'))!.color
    const forward = junctions.rows.find(r =>
      r.kinds.includes('splitForward'),
    )!.color
    expect(rows(scales, 'junctions')).toEqual([
      ['Reverse transcript strand', expect.any(String)],
    ])
    const arcRows = rows(scales, 'arcs')
    expect(arcRows).toContainEqual(['Split read (duplication-type)', back])
    expect(arcRows.filter(([label]) => label?.startsWith('RL'))).toHaveLength(1)
    expect(arcRows.filter(([, color]) => color === back)).toHaveLength(1)
    expect(arcRows.filter(([, color]) => color === forward)).toEqual([
      ['Split read (deletion-type)', forward],
    ])
  })

  test('keys gap deletions as their own whatever the read arcs key, and never as split reads', () => {
    const gapped = junctionLegend(new Set(), palette, new Set(['gapDeletion']))
    const forward = gapped.rows[0]!.color
    const withoutSplits = scalesWith(
      getArcLegendItems(new Set(['normalInsert']), palette),
      gapped,
    )
    expect(rows(withoutSplits, 'junctions')).toEqual([
      ['Deletion (gapped reads)', forward],
    ])
    expect(
      rows(withoutSplits, 'arcs').filter(([label]) =>
        String(label).startsWith('Split'),
      ),
    ).toEqual([])
    const withSplits = scalesWith(
      getArcLegendItems(new Set(['splitForward']), palette),
      junctionLegend(
        new Set(),
        palette,
        new Set(['gapDeletion', 'splitForward']),
      ),
    )
    expect(rows(withSplits, 'junctions')).toEqual([
      ['Deletion (gapped reads)', forward],
    ])
    expect(rows(withSplits, 'arcs')).toEqual([
      ['Split read (deletion-type)', forward],
    ])
  })

  test('keeps a split class the read arcs paint in no color of theirs', () => {
    const arcs = getArcLegendItems(new Set(['normalInsert']), palette)
    expect(rows(scalesWith(arcs), 'junctions').map(([label]) => label)).toEqual(
      [
        'Reverse transcript strand',
        'Split junction (deletion-type)',
        'Split junction (duplication-type)',
      ],
    )
  })
})

describe('the alignment marks section', () => {
  const palette = makeTestPalette()

  test('keys only the marks found, in one order, in their painted colors', () => {
    const items = cigarMarkLegendItems(
      new Set(['hardclip', 'mismatch', 'insertion'] as const),
      palette,
      false,
    )
    expect(items.map(i => i.label)).toEqual([
      'Insertion',
      'SNP/Mismatch',
      'Hard clip',
    ])
    expect(items[0]!.color).toBe(rgb255(palette.colorInsertion))
    expect(items[1]!.color).toBe(rgb255(palette.colorMutedSnpBase))
  })

  test('keys a widened exon last, as the plain fill at its darkest shade on an intron line', () => {
    const items = cigarMarkLegendItems(
      new Set(['insertion'] as const),
      palette,
      true,
    )
    const [r, g, b] = palette.readCategoryColors.plain
    const shade = 1 - FLOORED_EXON_MAX_DARKEN
    const exon = rgb255([r * shade, g * shade, b * shade])
    expect(items.map(i => i.label)).toEqual(['Insertion', WIDENED_EXON_LABEL])
    expect(items[1]!.color).toBe(exon)
    expect(items[1]!.swatches).toEqual([
      { color: exon, line: rgba255(palette.colorSkip, 0.5) },
    ])
  })

  test('keys a deletion while the pileup draws it, a mismatch only under the modification mute', () => {
    const found = new Set([
      'insertion',
      'deletion',
      'mismatch',
      'softclip',
    ] as const)
    const keyed = (
      showMismatches: boolean,
      drawsReadRows: boolean,
      baseLayer?: BaseLayer,
    ) => [
      ...keyedCigarMarks(found, { showMismatches, drawsReadRows, baseLayer }),
    ]
    const modifications: BaseLayer = {
      field: 'modifications',
      unmodified: false,
      filter: basesFilterOf([]),
    }
    expect(keyed(true, true, modifications)).toEqual([
      'insertion',
      'deletion',
      'mismatch',
      'softclip',
    ])
    expect(keyed(true, true)).toEqual(['insertion', 'deletion', 'softclip'])
    expect(keyed(false, true, modifications)).toEqual(['insertion', 'softclip'])
    expect(keyed(true, false, modifications)).toEqual(['insertion', 'softclip'])
  })

  test('is its own section after the read colors, and absent when empty', () => {
    const scales = (cigarMarks: LegendItem[]) =>
      getAlignmentsColorScales({
        legendItems: () => [{ color: 'red', label: '5mC' }],
        arcLegendTitle: 'Arc colors',
        arcLegendItems: () => [],
        junctionLegend: junctionLegend(new Set(), palette, new Set()),
        cigarMarks,
      }).filter(s => s.kind === 'categorical' && s.entries.length > 0)
    expect(
      scales(
        cigarMarkLegendItems(new Set(['insertion'] as const), palette, false),
      ).map(s => s.title),
    ).toEqual(['Read colors', 'Alignment marks'])
    expect(scales([]).map(s => s.title)).toEqual(['Read colors'])
  })
})
