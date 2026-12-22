import { resolvePalette } from '@jbrowse/core/ui/palette'
import { colorNotices } from '@jbrowse/core/util/colorScale'

import { buildArcColorPalette } from '../shaders/palettes.ts'
import { UNIFORM_SLOT_ARRAYS } from '../shaders/slang/read.iface.generated.ts'
import {
  ALIGNMENTS_FIELD_PRESETS,
  alignmentsColorEncoding,
  alignmentsColorProblems,
  readColorFieldOf,
  writtenReadCategoryColors,
} from '../shared/alignmentsColor.ts'
import { colorSettingOf } from '../shared/colorSetting.fixture.ts'
import { getReadDisplayLegendItems } from '../shared/legendUtils.ts'
import {
  READ_COLOR_CATEGORY,
  categorySwatchColor,
  readColorFromCategoryIndex,
  rgb255,
} from './colorUtils.ts'
import { buildColorPaletteFromPalette } from './components/alignmentComponentUtils.ts'
import {
  PILEUP_UNIFORMS_SIZE_BYTES,
  pileupUniformViews,
  writePileupPalette,
} from './renderers/pileupUniforms.ts'
import { makeTestRenderState } from './testUtils.ts'

import type { ColorPalette } from '../shaders/colors.ts'
import type { ReadColorCategory, SwatchCategory } from './colorUtils.ts'
import type { ColorSlots } from '@jbrowse/core/util/colorScale'

function paletteFor(color: ColorSlots) {
  const setting = colorSettingOf(color)
  return buildColorPaletteFromPalette(resolvePalette({}), {
    declared: writtenReadCategoryColors(
      setting,
      alignmentsColorEncoding(setting),
    ),
  })
}

const DEFAULT = buildColorPaletteFromPalette(resolvePalette({}))

function uniformColor(palette: ColorPalette, category: ReadColorCategory) {
  const views = pileupUniformViews(new ArrayBuffer(PILEUP_UNIFORMS_SIZE_BYTES))
  writePileupPalette(views, makeTestRenderState({ colors: palette }))
  const o =
    UNIFORM_SLOT_ARRAYS.readCategoryColor[READ_COLOR_CATEGORY[category]]!
  return rgb255([views.f32[o]!, views.f32[o + 1]!, views.f32[o + 2]!])
}

const ONE_READ = {
  readStrands: Int8Array.of(1),
  readFlags: Uint16Array.of(0),
  readMapqs: Uint8Array.of(0),
  readInsertSizes: Float32Array.of(0),
  readPairOrientations: Uint8Array.of(0),
  readFillColors: new Uint32Array(0),
  readInterchrom: Uint8Array.of(0),
}

function everyPathPaints(palette: ColorPalette, category: SwatchCategory) {
  return [
    uniformColor(palette, category),
    categorySwatchColor(category, palette),
    readColorFromCategoryIndex(
      READ_COLOR_CATEGORY[category],
      0,
      ONE_READ,
      palette,
    ),
  ]
}

describe('a declared range on a preset field', () => {
  const palette = paletteFor({
    field: 'insertSizeAndOrientation',
    scale: { domain: ['RR'], range: ['#d95f02'] },
  })

  test('paints RR its color and leaves the normal insert at its default on every backend', () => {
    expect(everyPathPaints(palette, 'pairRR')).toEqual(
      new Array(3).fill('rgb(217,95,2)'),
    )
    expect(everyPathPaints(palette, 'normalInsert')).toEqual(
      new Array(3).fill(categorySwatchColor('normalInsert', DEFAULT)),
    )
  })

  test("a normal override reaches the arc band's baseline", () => {
    const normal = paletteFor({
      field: 'insertSizeAndOrientation',
      scale: { type: 'ordinal', domain: ['normal'], range: ['#1b9e77'] },
    })
    expect(rgb255(buildArcColorPalette(normal)[0]!)).toBe('rgb(27,158,119)')
  })

  test('the key names RR in the declared color and the normal insert in its default', () => {
    const items = getReadDisplayLegendItems({
      colorField: 'insertSizeAndOrientation',
      palette,
      presentCategories: new Set<ReadColorCategory>(['normalInsert', 'pairRR']),
    })
    expect(items.map(i => i.color)).toEqual([
      'rgb(217,95,2)',
      categorySwatchColor('normalInsert', DEFAULT),
    ])
  })
})

// The mate and chain levels an orientation field paints are its levels too,
// so a domain names them and a range recolors them like LR or RR.
test('an orientation field names its mate and chain levels', () => {
  const palette = paletteFor({
    field: 'insertSizeAndOrientation',
    scale: {
      type: 'ordinal',
      domain: [
        'interchrom',
        'mateUnmapped',
        'splitInverted',
        'unpairedSplitReverse',
      ],
      range: ['#ff0000', '#00ff00', '#0000ff', '#ffff00'],
    },
  })
  expect(everyPathPaints(palette, 'interchrom')[0]).toBe('rgb(255,0,0)')
  expect(everyPathPaints(palette, 'unmappedMate')[0]).toBe('rgb(0,255,0)')
  expect(everyPathPaints(palette, 'splitInverted')[0]).toBe('rgb(0,0,255)')
  expect(everyPathPaints(palette, 'revStrand')[0]).toBe('rgb(255,255,0)')
  expect(
    alignmentsColorProblems(
      colorSettingOf({
        field: 'insertSizeAndOrientation',
        scale: { type: 'ordinal', domain: ['interchrom', 'splitSameStrand'] },
      }),
    ),
  ).toEqual([])
})

// A range with no domain indexes the levels by position, and the two split
// segment levels sit where `unpairedSplitInverted` (revStrand) and
// `unpairedSplitSameStrand` (fwdStrand) sat, so a beta config's range keeps
// painting the same buckets.
test('a range with no domain colors the reverse split segment before the forward one', () => {
  const range = Array.from(
    { length: 12 },
    (_, i) => `#0000${i.toString(16).padStart(2, '0')}`,
  )
  const palette = paletteFor({
    field: 'insertSizeAndOrientation',
    scale: { range },
  })
  expect(everyPathPaints(palette, 'revStrand')).toEqual(
    new Array(3).fill('rgb(0,0,10)'),
  )
  expect(everyPathPaints(palette, 'fwdStrand')).toEqual(
    new Array(3).fill('rgb(0,0,11)'),
  )
})

test('a domain naming a retired split segment level says so and recolors nothing', () => {
  for (const retired of ['unpairedSplitInverted', 'unpairedSplitSameStrand']) {
    const color = {
      field: 'insertSizeAndOrientation',
      scale: { domain: [retired, 'RR'], range: ['#ff0000', '#00ff00'] },
    }
    expect(alignmentsColorProblems(colorSettingOf(color))).toEqual([
      expect.stringContaining(`"${retired}" names no level`),
    ])
    const palette = paletteFor(color)
    for (const category of ['fwdStrand', 'revStrand'] as const) {
      expect(everyPathPaints(palette, category)).toEqual(
        everyPathPaints(DEFAULT, category),
      )
    }
    expect(everyPathPaints(palette, 'pairRR')[0]).toBe('rgb(0,255,0)')
  }
})

describe('the three levels that share the neutral default', () => {
  const LEVELS: [ColorSlots, SwatchCategory][] = [
    [
      {
        field: 'insertSizeAndOrientation',
        scale: { type: 'ordinal', domain: ['normal'] },
      },
      'normalInsert',
    ],
    [{ field: 'tags.HP', scale: { domain: [''] } }, 'noTagValue'],
    [
      { field: 'mapq', scale: { type: 'ordinal', domain: ['255'] } },
      'mapqUnavailable',
    ],
  ]
  const neutral = categorySwatchColor('normalInsert', DEFAULT)

  test('share one default color', () => {
    for (const [, category] of LEVELS) {
      expect(categorySwatchColor(category, DEFAULT)).toBe(neutral)
    }
  })

  test.each(LEVELS)('%o overrides %s alone', (color, category) => {
    const palette = paletteFor({
      ...color,
      scale: { ...color.scale, range: ['#1b9e77'] },
    })
    for (const [, other] of LEVELS) {
      expect([other, everyPathPaints(palette, other)]).toEqual([
        other,
        new Array(3).fill(other === category ? 'rgb(27,158,119)' : neutral),
      ])
    }
  })

  test('a range over insert size colors short, normal and long first', () => {
    const palette = paletteFor({
      field: 'insertSizeAndOrientation',
      scale: { range: ['#000000', '#888888', '#ffffff'] },
    })
    expect(
      (['shortInsert', 'normalInsert', 'longInsert'] as const).map(c =>
        categorySwatchColor(c, palette),
      ),
    ).toEqual(['rgb(0,0,0)', 'rgb(136,136,136)', 'rgb(255,255,255)'])
  })
})

describe('a domain that names no level says so', () => {
  // the schema's rules, then the reads' own, as the display's notice lists them
  const notices = (color: ColorSlots) => {
    const setting = colorSettingOf(color)
    return [
      ...colorNotices(setting, ALIGNMENTS_FIELD_PRESETS),
      ...alignmentsColorProblems(setting),
    ]
  }

  test("strand's levels are 1 and -1, so '+' names none", () => {
    expect(
      notices({
        field: 'strand',
        scale: { domain: ['+', '-'], range: ['#f00', '#00f'] },
      }),
    ).toEqual([
      'encoding.color.scale.domain: "+" names no level of strand, whose levels are 1, -1',
      'encoding.color.scale.domain: "-" names no level of strand, whose levels are 1, -1',
    ])
  })

  test('insert size names its levels under the unset scale, and a cut point names none', () => {
    expect(
      notices({
        field: 'insertSizeAndOrientation',
        scale: { domain: ['normal', 'RL'], range: ['#1b9e77', '#008080'] },
      }),
    ).toEqual([])
    expect(
      notices({
        field: 'insertSizeAndOrientation',
        scale: { domain: ['150'] },
      }),
    ).toEqual([
      'encoding.color.scale.domain: "150" names no level of insertSizeAndOrientation, whose levels are short, normal, long, RL, RR, LL, mateUnmapped, interchrom, splitInverted, splitSameStrand, unpairedSplitReverse, unpairedSplitForward, splitInversionLL, splitInversionRR, splitDuplication, splitInterchrom',
    ])
  })

  test('a per-base field names the layer that draws it', () => {
    expect(notices({ field: 'modifications' })).toEqual([
      'encoding.color.field: modifications is drawn a cell per base, which pileup.bases paints over the reads',
    ])
    expect(notices({ field: 'baseQuality' })).toHaveLength(1)
  })

  test.each(['split', 'spliced', 'pairing', 'svKind'])(
    '%s is not a read color, and the notice names the facet',
    field => {
      expect(notices({ field })).toEqual([
        `encoding.color.field: ${field} is not a read color; facet: "${field}" sections the reads by it`,
      ])
      expect(
        readColorFieldOf(alignmentsColorEncoding(colorSettingOf({ field }))),
      ).toBeUndefined()
    },
  )

  test('pairOrientation points at the color that paints it, then the facet', () => {
    expect(notices({ field: 'pairOrientation' })).toEqual([
      'encoding.color.field: pairOrientation is not a read color; "insertSizeAndOrientation" paints it along with the insert size, and facet: "pairOrientation" sections the reads by it',
    ])
  })

  test('svSignal is not a read color, and the notice names the filter and the SV kind facet', () => {
    expect(notices({ field: 'svSignal' })).toEqual([
      `encoding.color.field: svSignal is not a read color; filter svSignal keeps or hides it, and facet: "svKind" sections it by the kind of SV`,
    ])
    expect(
      readColorFieldOf(
        alignmentsColorEncoding(colorSettingOf({ field: 'svSignal' })),
      ),
    ).toBeUndefined()
  })

  test('a level the field has, or a tag value, passes', () => {
    expect(
      notices({
        field: 'insertSizeAndOrientation',
        scale: { type: 'ordinal', domain: ['RR'] },
      }),
    ).toEqual([])
    expect(notices({ field: 'tags.HP', scale: { domain: ['x'] } })).toEqual([])
  })

  test("names with no domain name the field's own levels", () => {
    expect(
      notices({ field: 'strand', scale: { names: ['Fwd', 'Rev'] } }),
    ).toEqual([])
    expect(
      notices({
        field: 'insertSizeAndOrientation',
        scale: { names: ['Short', 'Ok', 'Long'] },
      }),
    ).toEqual([])
    expect(
      notices({ field: 'strand', scale: { names: ['a', 'b', 'c'] } }),
    ).toEqual([
      'encoding.color.scale.names: names gives one value each its name in the key, and 3 names meet 2 values: a name past them names nothing',
    ])
    expect(
      notices({
        field: 'insertSizeAndOrientation',
        scale: { type: 'ordinal', domain: ['RR'], names: ['a', 'b'] },
      }),
    ).toHaveLength(1)
  })
})

test('nothing declared, or a range over an open field, leaves the defaults', () => {
  expect(paletteFor({ field: 'pairOrientation' }).readCategoryColors).toEqual(
    DEFAULT.readCategoryColors,
  )
  expect(
    paletteFor({ field: 'tags.HP', scale: { range: ['#ff0000'] } })
      .readCategoryColors,
  ).toEqual(DEFAULT.readCategoryColors)
})

describe('value fills the reads no field colors, scale.invalid the reads with no value', () => {
  const STEEL = 'rgb(70,130,180)'
  const neutral = categorySwatchColor('normalInsert', DEFAULT)

  test('value paints the plain read and no read a field colors', () => {
    const palette = paletteFor({ value: 'steelblue', field: 'tags.HP' })
    expect(uniformColor(palette, 'plain')).toBe(STEEL)
    expect(uniformColor(palette, 'tag')).toBe(uniformColor(DEFAULT, 'tag'))
    expect(everyPathPaints(palette, 'noTagValue')).toEqual(
      new Array(3).fill(neutral),
    )
  })

  test('scale.invalid paints a tag field before its bake and a read with no value', () => {
    const palette = paletteFor({
      field: 'tags.HP',
      scale: { invalid: 'steelblue' },
    })
    expect(uniformColor(palette, 'tag')).toBe(STEEL)
    expect(everyPathPaints(palette, 'noTagValue')).toEqual(
      new Array(3).fill(STEEL),
    )
    expect(uniformColor(palette, 'plain')).toBe(uniformColor(DEFAULT, 'plain'))
  })

  test('scale.invalid paints a read with no value under a ramp or a threshold too', () => {
    for (const scale of [
      { type: 'linear', invalid: 'steelblue' },
      { type: 'threshold', domain: ['5'], invalid: 'steelblue' },
    ]) {
      expect(
        everyPathPaints(paletteFor({ field: 'tags.NM', scale }), 'noTagValue'),
      ).toEqual(new Array(3).fill(STEEL))
    }
  })

  test('the read connections and the other neutral buckets keep the theme', () => {
    const palette = paletteFor({ value: 'steelblue' })
    for (const category of ['normalInsert', 'mapqUnavailable'] as const) {
      expect([category, everyPathPaints(palette, category)]).toEqual([
        category,
        new Array(3).fill(neutral),
      ])
    }
    expect(rgb255(buildArcColorPalette(palette)[0]!)).toBe(neutral)
  })

  test("a declared '' level colors the no-value read over scale.invalid", () => {
    const palette = paletteFor({
      field: 'tags.HP',
      scale: { invalid: 'steelblue', domain: [''], range: ['#1b9e77'] },
    })
    expect(categorySwatchColor('noTagValue', palette)).toBe('rgb(27,158,119)')
    expect(uniformColor(palette, 'tag')).toBe(STEEL)
  })
})
