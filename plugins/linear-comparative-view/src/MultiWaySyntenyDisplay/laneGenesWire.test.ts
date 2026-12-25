import { setConf } from '@jbrowse/core/configuration'
import { SimpleFeature } from '@jbrowse/core/util'
import { fieldTextReader } from '@jbrowse/core/util/fieldReader'
import createJexlInstance from '@jbrowse/core/util/jexl'
import { getFeatureName } from '@jbrowse/plugin-features'
import { when } from 'mobx'

import { laneGeneFeatures, laneGeneSettings } from './geneGlyph.ts'
import { laneGenesOf, laneGenesWireOf } from './laneGenesWire.ts'
import { glyphsKey } from './multiwayGeometry.ts'
import { createDisplayWithSession } from './testEnv.ts'

import type { LaneGene } from './geneGlyph.ts'
import type { Feature, SimpleFeatureSerialized } from '@jbrowse/core/util'

const jexl = createJexlInstance()
const settings = laneGeneSettings()

function row(
  uniqueId: string,
  type: string,
  [start, end]: [number, number],
  subfeatures?: SimpleFeatureSerialized[],
  fields: Record<string, unknown> = {},
): SimpleFeatureSerialized {
  return {
    uniqueId,
    id: uniqueId,
    refName: 'chr1',
    type,
    start,
    end,
    ...(subfeatures ? { subfeatures } : {}),
    ...fields,
  }
}

const spliced = (id: string, [start, end]: [number, number]) => [
  row(`${id}-x1`, 'exon', [start, start + 100]),
  row(`${id}-x2`, 'exon', [end - 100, end]),
  row(`${id}-c1`, 'CDS', [start + 50, start + 100]),
  row(`${id}-c2`, 'CDS', [end - 100, end - 20]),
]

const isoforms = row(
  'gene1',
  'gene',
  [100, 5000],
  [
    row('short', 'mRNA', [100, 900], spliced('short', [100, 900]), {
      tag: 'MANE Select',
      biotype: 'protein_coding',
    }),
    row('long', 'mRNA', [100, 5000], spliced('long', [100, 5000]), {
      flag: 'only here',
    }),
    row('nc', 'lnc_RNA', [200, 700], [row('nc-x', 'exon', [200, 700])]),
  ],
  { name: 'GENE1', strand: -1 },
)
const operon = row(
  'operon1',
  'operon',
  [6000, 8000],
  [
    row('a', 'gene', [6000, 6900], [row('a-cds', 'CDS', [6000, 6900])]),
    row('b', 'gene', [7000, 8000], [row('b-cds', 'CDS', [7000, 8000])]),
  ],
  { regulon: 'lac', strand: 1 },
)
const besideItsProteins = row(
  'viral',
  'gene',
  [9000, 9900],
  [
    row('viral-m', 'mRNA', [9000, 9900], [row('vx', 'exon', [9000, 9900])]),
    row('p1', 'CDS', [9100, 9300], [row('p1-0', 'CDS', [9100, 9300])]),
    row('p2', 'CDS', [9500, 9700], [row('p2-0', 'CDS', [9500, 9700])]),
  ],
)
const loose = [
  row('cds', 'CDS', [10_000, 10_300]),
  row('trna', 'tRNA', [10_400, 10_500]),
  row('enhancer', 'enhancer', [10_600, 10_700]),
]
const rows = [isoforms, operon, besideItsProteins, ...loose]

const features = () => rows.map(r => new SimpleFeature(r))
const landed = (withParts: boolean) => {
  const args = { filter: [], settings, withParts }
  const wire = laneGenesWireOf(features(), args, jexl)
  return { wire, genes: laneGenesOf(structuredClone(wire), settings) }
}

const fieldsRead = [
  'name',
  'biotype',
  'flag',
  'regulon',
  'strand',
  'type',
  "jexl:get(feature,'name') || get(feature,'id')",
  "jexl:feature.strand == -1 ? 'reverse' : 'forward'",
  'jexl:feature.parent.regulon',
]
const read = (gene: LaneGene) => ({
  id: gene.feature.id(),
  full: gene.shape.full,
  thin: gene.shape.thin,
  drawn: [
    gene.drawn.id(),
    gene.drawn.get('start'),
    gene.drawn.get('end'),
    gene.drawn.get('strand'),
  ],
  drawsItself: gene.drawn === gene.feature,
  names: [getFeatureName(gene.feature), getFeatureName(gene.drawn)],
  fields: fieldsRead.map(field => {
    const text = fieldTextReader(field, jexl)
    const parent = gene.feature.parent?.()
    return [text(gene.feature), text(gene.drawn), parent && text(parent)]
  }),
})

test('a lane gene draws, names and colors the same without its parts', () => {
  const whole = laneGeneFeatures(features(), settings).map(read)
  expect(whole.map(gene => gene.id)).toEqual([
    'gene1',
    'a',
    'b',
    'viral',
    'cds',
    'trna',
  ])
  expect(landed(false).genes.map(read)).toEqual(whole)
  expect(landed(true).genes.map(read)).toEqual(whole)
})

test('only the drawn transcript crosses, and no exon', () => {
  const text = JSON.stringify(landed(false).wire)
  expect(text).toContain('"uniqueId":"short"')
  expect(text).not.toContain('"uniqueId":"long"')
  expect(text).not.toContain('subfeatures')
})

test('genes under one row cost one read of that row', () => {
  const genes = Array.from({ length: 200 }, (_, i) =>
    row(`g${i}`, 'gene', [100 * i, 100 * i + 50]),
  )
  const cluster = new SimpleFeature(row('all', 'operon', [0, 20_000], genes))
  const reads = jest.spyOn(SimpleFeature.prototype, 'toJSON')
  const wire = laneGenesWireOf([cluster], { filter: [], settings }, jexl)
  expect('genes' in wire && wire.genes).toHaveLength(200)
  expect(reads.mock.calls.length).toBeLessThan(200 * 6)
  reads.mockRestore()
})

test('a gene asked for with its parts keeps every transcript', () => {
  const [gene] = landed(true).genes
  const text = fieldTextReader("jexl:get(feature.subfeatures[1],'flag')", jexl)
  expect(text(gene!.feature)).toBe('only here')
})

const GENE = row(
  'on-ctgA',
  'gene',
  [300, 500],
  [
    row('t1', 'mRNA', [300, 500], [row('t1-c', 'CDS', [300, 500])], {
      product: 'kinase',
    }),
    row('t2', 'mRNA', [300, 400], [row('t2-c', 'CDS', [300, 400])], {
      product: 'pump',
    }),
  ].map(sub => ({ ...sub, refName: 'ctgA' })),
  { refName: 'ctgA', strand: 1 },
)

async function geneDisplay(
  details: () => Promise<unknown> = async () => ({ feature: GENE }),
  laneGenes: () => Promise<Feature[]> = async () => [new SimpleFeature(GENE)],
) {
  const calls: { name: string; args: Record<string, unknown> }[] = []
  const { display, session } = createDisplayWithSession({
    rpc: async (name, args) => {
      calls.push({ name, args })
      return name === 'MultiWayGetLaneGenes'
        ? laneGenes()
        : name === 'GetBasicFeatureDetails'
          ? details()
          : []
    },
  })
  const hits = () => {
    const cell = display.laneGlyphCells.get(glyphsKey(0))
    return cell?.kind === 'glyphs' ? cell.data.hits : []
  }
  await when(() => hits().length > 0, { timeout: 5000 })
  const pointAtGene = () => {
    const [hit] = hits()
    display.setHoverTarget(
      display.hitTest(
        (hit!.x1 + hit!.x2) / 2 + display.viewMap.offset,
        (hit!.y1 + hit!.y2) / 2 - display.scrollTop,
      ),
    )
  }
  const opened = () =>
    session.openedWidgets.map(
      widget => widget.featureData as SimpleFeatureSerialized,
    )
  return { display, session, calls, pointAtGene, opened, hits }
}

test('a click on a lane gene opens it with every transcript, read from its gene track', async () => {
  const { display, session, calls, pointAtGene, opened } = await geneDisplay()
  pointAtGene()
  expect(display.hoverTarget?.feature.get('subfeatures')).toBeUndefined()
  display.selectHovered()
  await when(() => session.selectionTrackId !== undefined, { timeout: 5000 })
  expect(session.selectionTrackId).toBe('volvox_genes')
  expect(opened()[0]!.subfeatures?.map(sub => sub.uniqueId)).toEqual([
    't1',
    't2',
  ])
  expect(
    calls.find(call => call.name === 'GetBasicFeatureDetails')!.args,
  ).toMatchObject({
    featureId: 'on-ctgA',
    adapterConfig: { type: 'Gff3TabixAdapter' },
    region: { assemblyName: 'volvox', refName: 'ctgA', start: 300, end: 500 },
  })
  expect(display.selectedGlyphHits[0]).toHaveLength(1)
})

test.each<[string, () => Promise<unknown>, string]>([
  ['answers no gene by its id', async () => ({}), ''],
  [
    'fails',
    async () => {
      throw new Error('404')
    },
    ': Error: 404',
  ],
])(
  'a click whose read %s opens the gene as the lane holds it and says so',
  async (_name, details, reason) => {
    const logged = jest.spyOn(console, 'error').mockImplementation(() => {})
    const { display, session, pointAtGene, opened } = await geneDisplay(details)
    pointAtGene()
    display.selectHovered()
    await when(() => session.selectionTrackId !== undefined, { timeout: 5000 })
    expect(opened()[0]).toMatchObject({ uniqueId: 'on-ctgA', start: 300 })
    expect(JSON.stringify(session.notifications)).toContain(
      `Could not load this gene's transcripts${reason}`,
    )
    logged.mockRestore()
  },
)

test('a click on the piece of a gene past a circular origin opens the uncut gene and outlines the piece', async () => {
  const piece = { ...GENE, uniqueId: 'on-ctgA-origin', id: 'on-ctgA-origin' }
  const { display, session, pointAtGene, opened } = await geneDisplay(
    undefined,
    async () => [new SimpleFeature(piece)],
  )
  pointAtGene()
  display.selectHovered()
  await when(() => session.selectionTrackId !== undefined, { timeout: 5000 })
  expect(opened()[0]!.uniqueId).toBe('on-ctgA')
  expect(display.selectedGlyphHits[0]!.map(hit => hit.feature.id())).toEqual([
    'on-ctgA-origin',
  ])
})

test('a gene still being read opens nothing once empty space is clicked', async () => {
  const read = Promise.withResolvers()
  const { display, pointAtGene, opened } = await geneDisplay(() => read.promise)
  pointAtGene()
  display.selectHovered()
  display.setHoverTarget(undefined)
  display.selectHovered()
  read.resolve({ feature: GENE })
  await new Promise(resolve => setTimeout(resolve, 20))
  expect(opened()).toEqual([])
})

test('a gene still being read opens nothing once another feature is clicked', async () => {
  const reads = [Promise.withResolvers(), Promise.withResolvers()]
  let asked = 0
  const { display, session, pointAtGene, opened } = await geneDisplay(
    () => reads[asked++]!.promise,
  )
  pointAtGene()
  display.selectHovered()
  display.selectHovered()
  reads[1]!.resolve({ feature: { ...GENE, name: 'second' } })
  await when(() => session.selectionTrackId !== undefined, { timeout: 5000 })
  reads[0]!.resolve({ feature: { ...GENE, name: 'first' } })
  await reads[0]!.promise
  await new Promise(resolve => setTimeout(resolve, 20))
  expect(opened().map(gene => gene.name)).toEqual(['second'])
  expect(session.notifications).toEqual([])
})

test.each<['encoding' | 'utrs' | 'labels', Record<string, unknown>]>([
  ['encoding', { color: "jexl:get(feature.subfeatures[1],'product')" }],
  [
    'encoding',
    {
      color: {
        value: "jexl:feature.subfeatures.length > 1 ? 'red' : 'blue'",
      },
    },
  ],
  [
    'utrs',
    {
      encoding: {
        color: { value: "jexl:feature.subfeatures.length > 1 ? 'red' : 'tan'" },
      },
    },
  ],
  ['labels', { name: { field: "jexl:getUnbranched(feature,'product')" } }],
])(
  '`%s` %j reads a lane gene whole, and a color of its own fields does not',
  async (slot, value) => {
    const { display } = await geneDisplay()
    const parts = () =>
      display.laneGenes.held.get('volvox')?.genes[0]?.feature.get('subfeatures')
        ?.length
    expect(parts()).toBeUndefined()
    setConf(display, slot, value)
    await when(() => parts() === 2, { timeout: 5000 })
    setConf(display, ['encoding', 'color'], {
      value: "jexl:feature.strand > 0 ? 'red' : 'blue'",
    })
    expect(display.readsGeneParts).toBe(slot !== 'encoding')
  },
)

test('a lane keeps its colors until the transcripts a new color reads have landed', async () => {
  const whole = Promise.withResolvers<Feature[]>()
  let asked = 0
  const { display, hits } = await geneDisplay(undefined, async () =>
    asked++ === 0 ? [new SimpleFeature(GENE)] : whole.promise,
  )
  const fill = () => hits()[0]?.fill?.css
  setConf(display, ['encoding', 'color'], { value: 'tan' })
  const before = fill()
  setConf(display, ['encoding', 'color'], {
    value: "jexl:feature.subfeatures.length > 1 ? 'red' : 'blue'",
  })
  expect(fill()).toBe(before)
  whole.resolve([new SimpleFeature(GENE)])
  await when(() => fill() !== before, { timeout: 5000 })
  expect(fill()).toBe('red')
})

test('a gene paints by a field only another transcript has', async () => {
  const { display, hits } = await geneDisplay()
  setConf(display, 'encoding', {
    color: "jexl:get(feature.subfeatures[1],'product')",
  })
  await when(() => hits()[0]?.fill?.key === 'pump', { timeout: 5000 })
})
