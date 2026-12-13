import { getConfigurationSchemaMetadata } from '@jbrowse/core/configuration'
import { rampLutOf } from '@jbrowse/core/util/colorRamp'

import { WIGGLE_NEG_COLOR_DEFAULT, WIGGLE_POS_COLOR_DEFAULT } from '../util.ts'
import {
  paintedWiggleColor,
  resolveWiggleColor,
  resolvedWiggleColorOf,
  wiggleColorEncoding,
  wiggleColorProblems,
  wiggleColorWritten,
  wiggleColorsBySource,
} from './wiggleColor.ts'
import { wiggleColorSchema } from './wiggleColorConfigSchema.ts'

import type { ColorSetting } from '@jbrowse/display-kit/colorConfigSchema'

const color = ({
  scale,
  ...over
}: Partial<Omit<ColorSetting, 'scale'>> & {
  scale?: Partial<ColorSetting['scale']>
}): ColorSetting => ({
  value: undefined,
  field: '',
  legend: {},
  ...over,
  scale: { type: undefined, domain: [], range: [], ...scale },
})

const resolved = (written: ColorSetting, origin: number) =>
  resolveWiggleColor(wiggleColorEncoding(written), origin)

test('a threshold past the cuts the shader reads is a problem', () => {
  const domain = Array.from({ length: 9 }, (_, i) => String(i + 1))
  const problems = (cuts: string[]) =>
    wiggleColorProblems(
      color({ scale: { type: 'threshold', domain: cuts } }),
      'xyplot',
    )
  expect(problems(domain)).toEqual([
    'encoding.color.scale.domain: a wiggle threshold reads at most 8 cuts, and the 1 past them draw no band',
  ])
  expect(problems(domain.slice(1))).toEqual([])
})

test('a gradient is no problem on any mark', () => {
  const ramp = color({
    field: 'score',
    scale: { type: 'linear', scheme: 'viridis' },
  })
  for (const rendering of [
    'line',
    'linecenter',
    'xyplot',
    'density',
  ] as const) {
    expect(wiggleColorProblems(ramp, rendering)).toEqual([])
  }
})

test('a bare value paints both sides', () => {
  expect(resolved(color({ value: 'green' }), 0)).toEqual({
    posColor: 'green',
    negColor: 'green',
    cuts: [0],
    innerColors: [],
    rampLut: null,
    rampMid: undefined,
    rowFade: false,
  })
})

test('an empty threshold domain cuts at the origin, in the wiggle defaults', () => {
  expect(resolved(color({ field: 'score' }), 3)).toEqual({
    posColor: WIGGLE_POS_COLOR_DEFAULT,
    negColor: WIGGLE_NEG_COLOR_DEFAULT,
    cuts: [3],
    innerColors: [],
    rampLut: null,
    rampMid: undefined,
    rowFade: false,
  })
})

test('each cut after the first adds a band, painted by the next range color', () => {
  const out = resolved(
    color({
      field: 'score',
      scale: {
        type: 'threshold',
        domain: ['2', '-2'],
        range: ['blue', 'grey', 'red'],
      },
    }),
    0,
  )
  expect(out).toMatchObject({
    cuts: [-2, 2],
    negColor: 'blue',
    innerColors: ['grey'],
    posColor: 'red',
  })
})

test('a band a threshold range leaves out paints the no-category grey', () => {
  const out = resolved(
    color({
      field: 'score',
      scale: { type: 'threshold', domain: ['-2', '0', '2'] },
    }),
    0,
  )
  expect(out.innerColors).toEqual(['#afafaf', '#afafaf'])
  expect([out.negColor, out.posColor]).toEqual([
    WIGGLE_NEG_COLOR_DEFAULT,
    WIGGLE_POS_COLOR_DEFAULT,
  ])
})

test('a threshold domain names the cut and the range the two sides', () => {
  const out = resolved(
    color({
      field: 'score',
      scale: {
        type: 'threshold',
        domain: ['2'],
        range: ['#2166ac', '#b2182b'],
      },
    }),
    0,
  )
  expect(out.cuts[0]).toBe(2)
  expect(out.negColor).toBe('#2166ac')
  expect(out.posColor).toBe('#b2182b')
})

test('a scheme resolves to the LUT both backends index', () => {
  const out = resolved(
    color({ field: 'score', scale: { type: 'linear', scheme: 'viridis' } }),
    0,
  )
  expect(out.rampLut).toEqual(rampLutOf({ scheme: 'viridis' }))
})

// A ramp field named anything else used to become linear because a ramp was
// written; the scale follows the field alone now, and a ramp asks for linear.
test('a range written under an unset scale does not turn score into a ramp', () => {
  const out = resolved(
    color({ field: 'score', scale: { range: ['white', 'red'] } }),
    0,
  )
  expect(out.rampLut).toBeNull()
  expect([out.negColor, out.posColor]).toEqual(['white', 'red'])
})

test('reverse turns a ramp and its ends round', () => {
  const forward = resolved(
    color({
      field: 'score',
      scale: { type: 'linear', range: ['white', 'red'] },
    }),
    0,
  )
  const reversed = resolved(
    color({
      field: 'score',
      scale: { type: 'linear', range: ['white', 'red'], reverse: true },
    }),
    0,
  )
  expect([reversed.negColor, reversed.posColor]).toEqual(['red', 'white'])
  expect(reversed.rampLut).not.toBe(forward.rampLut)
  expect([...reversed.rampLut!.slice(0, 4)]).toEqual([
    ...forward.rampLut!.slice(-4),
  ])
})

test("a scheme's two colors are its table's ends", () => {
  const out = resolved(
    color({ field: 'score', scale: { type: 'linear', scheme: 'viridis' } }),
    0,
  )
  const lut = rampLutOf({ scheme: 'viridis' })
  const last = lut.length - 4
  expect([out.negColor, out.posColor]).toEqual([
    `rgb(${lut[0]},${lut[1]},${lut[2]})`,
    `rgb(${lut[last]},${lut[last + 1]},${lut[last + 2]})`,
  ])
})

test('a linear scale with no range or scheme paints viridis', () => {
  const out = resolved(color({ field: 'score', scale: { type: 'linear' } }), 0)
  expect(out.rampLut).toEqual(rampLutOf({ scheme: 'viridis' }))
  expect(
    resolved(
      color({ field: 'score', scale: { type: 'linear', reverse: true } }),
      0,
    ).rampLut,
  ).toEqual(rampLutOf({ scheme: 'viridis', reverse: true }))
})

test('CSS stops build one cached LUT, and domainMid moves the pivot', () => {
  const written = color({
    field: 'score',
    scale: { type: 'linear', range: ['white', 'red'], domainMid: 2 },
  })
  const out = resolved(written, 0)
  expect(out.cuts[0]).toBe(2)
  expect(out.rampLut).toBe(resolved(written, 0).rampLut)
  expect(out.rampLut).not.toBeNull()
})

test('one CSS stop paints flat, as a one-stop ramp does on every display', () => {
  const written = color({
    field: 'score',
    scale: { type: 'linear', range: ['red'] },
  })
  const out = resolved(written, 3)
  expect(out.rampLut).toBe(rampLutOf({ range: ['red'] }))
  expect(out.rampMid).toBeUndefined()
  expect(resolved(written, -7).rampLut).toBe(out.rampLut)
  expect([out.posColor, out.negColor]).toEqual(['red', 'red'])
})

test('a ramp takes its transform from the y scale, so log is refused', () => {
  expect(() => wiggleColorSchema.create({ scale: { type: 'log' } })).toThrow()
  expect(
    wiggleColorSchema.create({ scale: { type: 'linear' } }).scale.type,
  ).toBe('linear')
})

test('the channel reads score or source, and a written scale implies score', () => {
  const meta = getConfigurationSchemaMetadata(wiggleColorSchema)
  expect(meta?.options.impliedField).toBe('score')
  expect(wiggleColorSchema.create({ field: 'source' }).field).toBe('source')
  expect(() => wiggleColorSchema.create({ field: 'pvalue' })).toThrow()
})

test('a color writing nothing colors by source on bars, score on a heatmap', () => {
  expect(wiggleColorsBySource(color({}), false)).toBe(true)
  expect(wiggleColorsBySource(color({}), true)).toBe(false)
  expect(wiggleColorsBySource(color({ field: 'source' }), true)).toBe(true)
  expect(wiggleColorsBySource(color({ field: 'score' }), false)).toBe(false)
  expect(
    wiggleColorsBySource(color({ scale: { range: ['a', 'b'] } }), false),
  ).toBe(false)
})

test('a source color paints the pair where a row has no color, and says what it ignores', () => {
  const painted = paintedWiggleColor(
    color({ field: 'source', scale: { type: 'linear' } }),
    { rect: true, origin: 0 },
  )
  expect(painted.scale.type).toBeUndefined()
  expect(
    wiggleColorProblems(
      color({ field: 'source', scale: { range: ['red', 'blue'] } }),
      'xyplot',
    ),
  ).toEqual([expect.stringContaining('set the colors in rows.colors')])
  expect(wiggleColorProblems(color({ field: 'source' }), 'density')).toEqual([])
})

test('a heatmap over source fades each row from white at the origin, and nothing else does', () => {
  const of = (written: ColorSetting, rect: boolean) =>
    resolvedWiggleColorOf(
      written,
      wiggleColorEncoding(paintedWiggleColor(written, { rect, origin: 3 })),
      { rect, origin: 3 },
    )
  const fading = of(color({ field: 'source' }), true)
  expect(fading).toMatchObject({ rowFade: true, rampMid: 3, rampLut: null })
  expect(fading.posColor).toBe(WIGGLE_POS_COLOR_DEFAULT)
  expect(fading.negColor).toBe(WIGGLE_NEG_COLOR_DEFAULT)
  expect(of(color({ field: 'source' }), false).rowFade).toBe(false)
  expect(of(color({}), true)).toMatchObject({ rowFade: false })
  expect(of(color({}), true).rampLut).not.toBeNull()
  expect(of(color({ field: 'score' }), true).rowFade).toBe(false)
})

test('a written value or painted scale member is written; key names alone are not', () => {
  expect(wiggleColorWritten(color({}))).toBe(false)
  expect(wiggleColorWritten(color({ scale: { names: ['loss'] } }))).toBe(false)
  expect(wiggleColorWritten(color({ value: 'red' }))).toBe(true)
  expect(wiggleColorWritten(color({ scale: { range: ['a', 'b'] } }))).toBe(true)
  expect(wiggleColorWritten(color({ scale: { type: 'linear' } }))).toBe(true)
})

test('a reversed threshold swaps the wiggle defaults, and keeps a written color', () => {
  const reversed = (scale: Partial<ColorSetting['scale']>) =>
    resolved(
      color({ field: 'score', scale: { type: 'threshold', ...scale } }),
      0,
    )
  expect(reversed({ reverse: true })).toMatchObject({
    negColor: WIGGLE_POS_COLOR_DEFAULT,
    posColor: WIGGLE_NEG_COLOR_DEFAULT,
    innerColors: [],
  })
  expect(reversed({ domain: ['-2', '0', '2'], reverse: true })).toMatchObject({
    negColor: WIGGLE_POS_COLOR_DEFAULT,
    posColor: WIGGLE_NEG_COLOR_DEFAULT,
    innerColors: ['#afafaf', '#afafaf'],
  })
  expect(
    reversed({ domain: ['2'], range: ['green'], reverse: true }),
  ).toMatchObject({ negColor: 'green', posColor: WIGGLE_NEG_COLOR_DEFAULT })
})
