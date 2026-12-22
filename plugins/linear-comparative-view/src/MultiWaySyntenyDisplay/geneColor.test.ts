import { utrDefaultColor } from '@jbrowse/core/ui/palette'
import { SimpleFeature } from '@jbrowse/core/util'
import { MISCONFIGURED_COLOR } from '@jbrowse/core/util/color'
import { cssColorToABGR } from '@jbrowse/core/util/colorBits'
import createJexlInstance from '@jbrowse/core/util/jexl'
import {
  colorEncodingOf,
  colorFieldOf,
  colorSnapshotOf,
} from '@jbrowse/display-kit/colorConfigSchema'

import { configSchemaFactory } from './configSchema.ts'
import {
  dealGeneColors,
  geneColorEncodingOf,
  geneColorRampOf,
  geneColors,
} from './geneColor.ts'

const jexl = createJexlInstance()
const schema = configSchemaFactory()
const gene = new SimpleFeature({
  uniqueId: 'g1',
  refName: 'chr1',
  start: 0,
  end: 100,
})

function utrOf(snapshot: Record<string, unknown>) {
  const conf = schema.create({
    type: 'MultiWaySyntenyDisplay',
    displayId: 'utr',
    ...snapshot,
  })
  const { fill, utr } = geneColors(
    conf,
    colorEncodingOf(colorSnapshotOf(conf.encoding.color)),
    conf.utrs.encoding.color.value,
    jexl,
  )
  return utr(gene, fill({ feature: gene }, undefined))
}

test('a UTR keeps the contrasting blue where nothing sets the fill', () => {
  expect(utrOf({})).toBe(cssColorToABGR(utrDefaultColor))
})

test('a UTR takes the gene fill a written color sets, as on the feature track', () => {
  expect(utrOf({ encoding: { color: { value: 'teal' } } })).toBe(
    cssColorToABGR('teal'),
  )
})

test('utrs.encoding.color paints every UTR over the fill', () => {
  expect(
    utrOf({
      encoding: { color: { value: 'teal' } },
      utrs: { encoding: { color: { value: 'orange' } } },
    }),
  ).toBe(cssColorToABGR('orange'))
})

test('score runs genes along a ramp over the features shown, and a UTR takes the fill', () => {
  const conf = schema.create({
    type: 'MultiWaySyntenyDisplay',
    displayId: 'ramp',
    encoding: {
      color: { field: 'score', scale: { range: ['black', 'white'] } },
    },
  })
  const encoding = geneColorEncodingOf(colorSnapshotOf(conf.encoding.color))
  const genes = [0, 5, 10].map(
    score =>
      new SimpleFeature({
        uniqueId: `s${score}`,
        refName: 'chr1',
        start: 0,
        end: 100,
        score,
      }),
  )
  const ramp = geneColorRampOf(encoding, jexl, () =>
    genes.map(feature => ({ feature })),
  )
  const { fill, utr } = geneColors(
    conf,
    encoding,
    undefined,
    jexl,
    undefined,
    ramp,
  )
  const [low, , high] = genes.map(g => fill({ feature: g }, undefined).packed)
  expect(low).toBe(cssColorToABGR('black'))
  expect(high).toBe(cssColorToABGR('white'))
  expect(utr(genes[2]!, fill({ feature: genes[2]! }, undefined))).toBe(high)
  expect(ramp!.keyScales('genes', undefined)[0]).toMatchObject({
    kind: 'ramp',
    domain: [0, 10],
  })
})

test.each([
  ['throws', 'jexl:nosuchfn(feature)'],
  ['does not compile', 'jexl:nosuchfn(feature'],
])(
  'a color field that %s paints a gene as having no value, in the lanes and the ramp',
  (_name, colorField) => {
    const encodingOf = (color: Record<string, unknown>) => {
      const conf = schema.create({
        type: 'MultiWaySyntenyDisplay',
        displayId: 'throws',
        encoding: { color: { field: colorField, ...color } },
      })
      return {
        conf,
        encoding: geneColorEncodingOf(colorSnapshotOf(conf.encoding.color)),
      }
    }
    const { conf, encoding } = encodingOf({})
    dealGeneColors(encoding, undefined, jexl, [{ feature: gene }])
    const field = colorFieldOf(encoding, undefined)!
    const { fill } = geneColors(conf, encoding, undefined, jexl)
    expect(fill({ feature: gene }, undefined).css).toBe(
      field.color(field.key(undefined)),
    )

    const scaled = encodingOf({ scale: { type: 'linear' } })
    const ramp = geneColorRampOf(scaled.encoding, jexl, () => [
      { feature: gene },
    ])!
    const { fill: rampFill } = geneColors(
      scaled.conf,
      scaled.encoding,
      undefined,
      jexl,
      undefined,
      ramp,
    )
    expect(rampFill({ feature: gene }, undefined).css).toBe(ramp.colorOf(''))
  },
)

test('a color expression that throws or answers nothing on a gene paints it the grey a feature track does', () => {
  const failing = "jexl:startsWith(feature.note,'k')?'red':'blue'"
  const noted = new SimpleFeature({
    uniqueId: 'noted',
    refName: 'chr1',
    start: 0,
    end: 100,
    note: 'kinase',
  })
  const colorsOf = (value: string) => {
    const conf = schema.create(
      {
        type: 'MultiWaySyntenyDisplay',
        displayId: 'failing',
        encoding: { color: { value } },
        utrs: { encoding: { color: { value } } },
      },
      { pluginManager: { jexl } },
    )
    return geneColors(
      conf,
      geneColorEncodingOf(colorSnapshotOf(conf.encoding.color)),
      conf.utrs.encoding.color.value,
      jexl,
    )
  }
  const grey = cssColorToABGR(MISCONFIGURED_COLOR)
  for (const value of [failing, 'jexl:feature.note']) {
    const { fill, utr } = colorsOf(value)
    expect(fill({ feature: gene }, undefined).packed).toBe(grey)
    expect(utr(gene, fill({ feature: gene }, undefined))).toBe(grey)
  }
  const { fill, utr } = colorsOf(failing)
  expect(fill({ feature: noted }, undefined).css).toBe('red')
  expect(utr(noted, fill({ feature: noted }, undefined))).toBe(
    cssColorToABGR('red'),
  )
})
