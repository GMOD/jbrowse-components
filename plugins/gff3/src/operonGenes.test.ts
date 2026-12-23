import { readFileSync } from 'node:fs'

import { parseLinesLazy } from '@gmod/gff-nostream'
import { getFeatureAdapterOrThrow } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import createJexlInstance from '@jbrowse/core/util/jexl'
import { autorun } from 'mobx'
import { firstValueFrom, toArray } from 'rxjs'

import { stringifyGFF3 } from '../../../packages/core/src/pluggableElementTypes/models/saveTrackFileTypes/gff3.ts'
import { createTestEnvironment } from '../../features/src/LinearBasicDisplay/testEnv.ts'
import { executeRenderFeatureData } from '../../features/src/RenderFeatureDataRPC/executeRenderFeatureData.ts'
import { FEATURE_NAME_FIELD } from '../../features/src/RenderFeatureDataRPC/featureNameField.ts'
import { drawnFeatures } from '../../features/src/RenderFeatureDataRPC/groupedGenes.ts'
import { GENE_GLYPH_DEFAULTS } from '../../features/src/RenderFeatureDataRPC/renderConfig.ts'
import { mockDisplayConfig } from '../../features/src/RenderFeatureDataRPC/testUtils.ts'
import Gff3Adapter from './Gff3Adapter/Gff3Adapter.ts'
import gff3ConfigSchema from './Gff3Adapter/configSchema.ts'
import { Gff3Feature } from './Gff3Feature.ts'
import Gff3TabixAdapter from './Gff3TabixAdapter/Gff3TabixAdapter.ts'
import tabixConfigSchema from './Gff3TabixAdapter/configSchema.ts'
import { transcriptsOnce } from './transcriptsOnce.ts'

import type { FeatureDataResult } from '../../features/src/RenderFeatureDataRPC/rpcTypes.ts'
import type { MockDisplayConfigOverrides } from '../../features/src/RenderFeatureDataRPC/testUtils.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { Feature } from '@jbrowse/core/util'

jest.mock('@jbrowse/core/data_adapters/getFeatureAdapter', () => ({
  getFeatureAdapterOrThrow: jest.fn(),
}))

const region = { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 10000 }

type Row = [
  type: string,
  start: number,
  end: number,
  attributes: string,
  strand?: '+' | '-',
]

function linesOf(rows: Row[]) {
  return rows.map(([type, start, end, attributes, strand = '+']) =>
    [
      'ctgA',
      't',
      type,
      start + 1,
      end,
      '.',
      strand,
      type === 'CDS' ? 0 : '.',
      attributes,
    ].join('\t'),
  )
}

function featuresOf(rows: Row[]) {
  return transcriptsOnce(parseLinesLazy(linesOf(rows))).map(
    (f, i) => new Gff3Feature(f, `ctgA-${i}`),
  )
}

// The only ATG of the sequence is at the first base of each CDS
function genomeOf(rows: Row[]) {
  const bases = Array.from({ length: region.end }, () => 'A')
  for (const [type, start] of rows) {
    if (type === 'CDS') {
      bases.splice(start, 3, 'A', 'T', 'G')
    }
  }
  return bases.join('')
}

async function render(
  rows: Row[],
  config: MockDisplayConfigOverrides = {},
  peptides = false,
  end = region.end,
) {
  const sequence = genomeOf(rows)
  jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
    getFeaturesArray: () => Promise.resolve(featuresOf(rows)),
    getRegionByteSize: () => Promise.resolve(undefined),
    getSequence: ({ start, end }: { start: number; end: number }) =>
      Promise.resolve(sequence.slice(start, end)),
  } as never)
  const displayConfig = mockDisplayConfig({
    ...GENE_GLYPH_DEFAULTS,
    labels: { name: FEATURE_NAME_FIELD, description: '' },
    ...config,
  })
  const result = await executeRenderFeatureData({
    pluginManager: { jexl: createJexlInstance() } as PluginManager,
    peptideCache: new Map() as never,
    args: {
      sessionId: 'test',
      adapterConfig: {},
      sequenceAdapter: {},
      region: { ...region, end },
      bpPerPx: 1,
      displayConfig,
      transcriptMode: displayConfig.transcriptMode,
      peptides,
    } as never,
  })
  return (result as unknown as { value: FeatureDataResult }).value
}

function laidOut(data: FeatureDataResult, height: number) {
  const { display, view } = createTestEnvironment().createDisplay()
  view.setDisplayedRegions([region])
  view.setWidth(1200)
  view.showAllRegions()
  display.setHeight(height)
  display.setRpcData(0, data, region)
  const dispose = autorun(() => {
    void display.renderDataMap
  })
  const laid = display.laidOutDataMap.get(0)!
  dispose()
  return laid
}

function ownedBy(owners: Uint32Array, item: number) {
  return [...owners.keys()].filter(i => owners[i] === item)
}

/** The boxes each feature draws, under its name */
function boxesByName(data: FeatureDataResult): Record<string, number[][]> {
  return Object.fromEntries(
    data.flatbushItems.map((item, i) => [
      item.name,
      ownedBy(data.rectFeatureIndices, i).map(rect => [
        data.rectPositions[rect * 2]!,
        data.rectPositions[rect * 2 + 1]!,
      ]),
    ]),
  )
}

const names = (data: FeatureDataResult) => data.flatbushItems.map(i => i.name)

const operon: Row = ['operon', 900, 6400, 'ID=o;Name=O']

const genes: Row[] = [
  ['gene', 1000, 2200, 'ID=a;Name=A;Parent=o'],
  ['CDS', 1000, 2200, 'ID=ca;Parent=a'],
  ['gene', 3000, 4200, 'ID=b;Name=B;Parent=o'],
  ['CDS', 3000, 4200, 'ID=cb;Parent=b'],
  ['gene', 5000, 6200, 'ID=c;Name=C;Parent=o'],
  ['CDS', 5000, 6200, 'ID=cc;Parent=c'],
]

// Transcripts naming the operon and every gene they cover, as BSGatlas writes
const shared: Row[] = [
  operon,
  ['transcript', 900, 6400, 'ID=t1;Name=T1;Parent=o,a,b,c'],
  ['exon', 900, 6400, 'Parent=t1'],
  ['transcript', 900, 4300, 'ID=t2;Name=T2;Parent=o,a,b'],
  ['exon', 900, 4300, 'Parent=t2'],
  ['transcript', 900, 2300, 'ID=t3;Name=T3;Parent=o,a'],
  ['exon', 900, 2300, 'Parent=t3'],
  ...genes.filter(([type]) => type === 'gene'),
  ['CDS', 1000, 2200, 'ID=ca;Parent=t1,t2,t3'],
  ['CDS', 3000, 4200, 'ID=cb;Parent=t1,t2'],
  ['CDS', 5000, 6200, 'ID=cc;Parent=t1'],
]

// The GFF3 spec's operon: its mRNA names the genes alone
const specMRNA = (cds: (gene: string) => string): Row[] => [
  operon,
  ['mRNA', 900, 6400, 'ID=t;Name=T;Parent=a,b,c'],
  ['exon', 900, 6400, 'Parent=t'],
  ...genes.map(([type, start, end, attrs]): Row => [
    type,
    start,
    end,
    type === 'CDS' ? cds(attrs.at(-1)!) : attrs,
  ]),
]

test.each(['all', 'representative'] as const)(
  'an operon’s genes all draw with transcripts %s, and none is an isoform',
  async transcriptMode => {
    const data = await render([operon, ...genes], { transcriptMode })
    expect(boxesByName(data)).toEqual({
      O: [[900, 6400]],
      A: [[1000, 2200]],
      B: [[3000, 4200]],
      C: [[5000, 6200]],
    })
    expect(data.hasMultiIsoformGenes).toBe(false)
  },
)

test.each([20, 40, 200])(
  'an operon’s genes all draw on a %s px track, and only its transcripts count as more',
  async height => {
    const laid = laidOut(await render(shared), height)
    const boxes = boxesByName(laid)
    expect(boxes.A!.length).toBeGreaterThan(0)
    expect(boxes.B).toEqual([[3000, 4200]])
    expect(boxes.C).toEqual([[5000, 6200]])
    expect(
      laid.flatbushItems
        .filter(
          i => laid.floatingLabelsData.get(i.featureId)?.moreIsoformsLabel,
        )
        .map(i => i.name)
        .filter(name => name !== 'O'),
    ).toEqual([])
  },
)

test('each gene of an operon has a name label, as a top-level gene has', async () => {
  const data = await render([operon, ...genes])
  expect(
    [...data.floatingLabelsData.values()].map(l => l.nameLabel?.text),
  ).toEqual(['O', 'A', 'B', 'C'])
})

test('geneLike keeps an operon and its genes, and no row that groups none', async () => {
  const filter = [{ field: 'geneLike', equal: true }]
  const island: Row[] = [
    ['CpG_island', 7000, 8000, 'ID=i;Name=I'],
    ['region', 7000, 7500, 'ID=r;Parent=i'],
  ]
  const data = await render([operon, ...genes, ...island], { filter })
  expect(names(data)).toEqual(['O', 'A', 'B', 'C'])
})

test('a filter reads each gene of an operon', async () => {
  const filter = [{ field: 'name', equal: 'B' }]
  expect(names(await render([operon, ...genes], { filter }))).toEqual(['B'])
})

test('genes under a row inside the operon draw too', async () => {
  const unit: Row = ['transcription_unit', 900, 6400, 'ID=u;Name=U;Parent=o']
  const nested = genes.map(([type, start, end, attrs]): Row => [
    type,
    start,
    end,
    attrs.replace('Parent=o', 'Parent=u'),
  ])
  expect(names(await render([operon, unit, ...nested]))).toEqual([
    'O',
    'U',
    'A',
    'B',
    'C',
  ])
})

test('a gene with spliced isoforms draws in an operon as it does outside one', async () => {
  const spliced = (parent: string): Row[] => [
    ['gene', 1000, 3000, `ID=g;Name=G${parent}`],
    ...['t', 'u'].flatMap((t, i): Row[] => [
      ['mRNA', 1000 + i * 100, 3000, `ID=${t};Name=${t};Parent=g`],
      ['exon', 1000 + i * 100, 1400, `Parent=${t}`],
      ['CDS', 1200, 1400, `ID=c${t};Parent=${t}`],
      ['exon', 2000, 3000, `Parent=${t}`],
      ['CDS', 2000, 2600, `ID=c${t};Parent=${t}`],
    ]),
  ]
  const drawn = async (rows: Row[]) => {
    const data = await render(rows)
    const gene = data.flatbushItems.findIndex(i => i.name === 'G')
    return {
      height: data.flatbushItems[gene]?.featureHeightPx,
      boxes: ownedBy(data.rectFeatureIndices, gene).map(i => [
        data.rectPositions[i * 2],
        data.rectPositions[i * 2 + 1],
        data.rectYs[i],
        data.rectHeights[i],
      ]),
      introns: ownedBy(data.lineFeatureIndices, gene).length,
      arrows: ownedBy(data.arrowFeatureIndices, gene).length,
    }
  }
  const outside = await drawn(spliced(''))
  expect(outside.boxes.length).toBeGreaterThan(4)
  expect(outside.introns).toBeGreaterThan(0)
  expect(outside.arrows).toBeGreaterThan(0)
  expect(await drawn([operon, ...spliced(';Parent=o')])).toEqual(outside)
})

test('a transcript several genes share draws once, and no gene draws past itself', async () => {
  const { O, ...rest } = boxesByName(await render(shared))
  expect(O!.filter(([, end]) => end === 6400)).toEqual([[900, 6400]])
  expect(O!.filter(([, end]) => end === 4300)).toEqual([[900, 4300]])
  expect(rest).toMatchObject({ B: [[3000, 4200]], C: [[5000, 6200]] })
  expect(rest.A!.every(([, end]) => end! <= 2300)).toBe(true)
})

test.each([
  ['Derives_from', (gene: string) => `Parent=t;Derives_from=${gene}`],
  ['position alone', () => 'Parent=t'],
])(
  'each CDS of a shared transcript reads as its own gene’s protein, by %s',
  async (_, cds) => {
    const { aminoAcidOverlay, flatbushItems } = await render(
      specMRNA(cds),
      {},
      true,
    )
    expect(
      aminoAcidOverlay
        ?.filter(aa => aa.aminoAcid === 'M')
        .map(aa => [
          flatbushItems[aa.flatbushIdx]!.name,
          aa.startBp,
          aa.proteinIndex,
        ]),
    ).toEqual([
      ['A', 1000, 0],
      ['B', 3000, 0],
      ['C', 5000, 0],
    ])
  },
)

test('an operon draws its longest transcript where one is drawn', async () => {
  const { O } = boxesByName(
    await render(shared, { transcriptMode: 'representative' }),
  )
  expect(O).toEqual([[900, 6400]])
})

test('a gene keeps the room of a transcript that runs past it', async () => {
  const data = await render([
    operon,
    ['gene', 1000, 2200, 'ID=a;Name=A;Parent=o'],
    ['mRNA', 950, 2500, 'ID=t;Name=T;Parent=o,a'],
    ['exon', 950, 2500, 'Parent=t'],
    ['CDS', 1000, 2200, 'ID=ca;Parent=t'],
  ])
  expect(data.flatbushItems.find(i => i.name === 'A')).toMatchObject({
    startBp: 950,
    endBp: 2500,
    wholeSpan: [1000, 2200],
  })
})

const outline = (f: Feature): unknown => [
  f.get('name') ?? f.get('id') ?? f.get('type'),
  ...(f.get('subfeatures') ?? []).map(outline),
]

test('an operon holds a shared transcript once, and each gene its own CDS', () => {
  expect(featuresOf(shared).map(outline)).toEqual([
    [
      'O',
      ['A', ['T3', ['exon'], ['ca']]],
      ['B', ['cb']],
      ['C', ['cc']],
      ['T1', ['exon']],
      ['T2', ['exon']],
    ],
  ])
  expect(featuresOf(specMRNA(() => 'ID=cds;Parent=t')).map(outline)).toEqual([
    ['O', ['A', ['cds']], ['B', ['cds']], ['C', ['cds']], ['T', ['exon']]],
  ])
})

const localPath = require.resolve('./test_data/shared_transcript.gff3')
const adapters = {
  plain: () =>
    new Gff3Adapter(gff3ConfigSchema.create({ gffLocation: { localPath } })),
  tabix: () =>
    new Gff3TabixAdapter(
      tabixConfigSchema.create({
        gffGzLocation: { localPath: `${localPath}.gz` },
        index: { location: { localPath: `${localPath}.gz.tbi` } },
      }),
    ),
}

describe.each(['plain', 'tabix'] as const)('through a %s file', kind => {
  const read = (refName: string, start: number, end: number) =>
    firstValueFrom(
      adapters[kind]()
        .getFeatures({ ...region, refName, start, end })
        .pipe(toArray()),
    )

  test('genes sharing a transcript with no row over them each hold their CDS beside it', async () => {
    const sharedOver = async (start: number, name: string, cds: string) => {
      const over = await read('ctgA', start, start + 1)
      const [gene, transcript] = over.toSorted((a, b) =>
        a.get('name')!.localeCompare(b.get('name')!),
      )
      expect(over).toHaveLength(2)
      expect(outline(gene!)).toEqual([name, [cds]])
      expect(outline(transcript!)).toEqual(['T', ['exon']])
      return transcript!.id()
    }
    expect(await sharedOver(3500, 'B', 'cb')).toBe(
      await sharedOver(5500, 'C', 'cc'),
    )
  })

  test('a gene in a region keeps its id in every window, whatever IDs its file repeats or leaves out', async () => {
    const namesById = new Map<string, Set<string | undefined>>()
    for (let start = 0; start < 9000; start += 1500) {
      const [row] = await read('ctgB', start, start + 3000)
      for (const gene of row!.get('subfeatures')!) {
        const known = namesById.get(gene.id()) ?? new Set()
        namesById.set(gene.id(), known.add(gene.get('name')))
      }
    }
    expect([...namesById.values()].map(known => [...known])).toEqual(
      Array.from({ length: 9 }, (_, i) => [`G${i}`]),
    )
  })

  test('a gene running past the transcript it shares is the same in view of its overhang alone', async () => {
    const geneOver = async (start: number, end: number) =>
      (await read('ctgC', start, end))
        .filter(f => f.get('type') === 'gene')
        .map(outline)
    expect(await geneOver(300, 800)).toEqual([['A', ['ca']]])
    expect(await geneOver(1000, 1500)).toEqual([['A', ['ca']]])
  })
})

/** The boxes of each row a feature draws, top to bottom */
function boxRows(data: FeatureDataResult, name: string) {
  const rows = new Map<number, number[][]>()
  const item = data.flatbushItems.findIndex(i => i.name === name)
  for (const rect of ownedBy(data.rectFeatureIndices, item)) {
    const y = data.rectYs[rect]!
    const box = [
      data.rectPositions[rect * 2]!,
      data.rectPositions[rect * 2 + 1]!,
    ]
    rows.set(y, [...(rows.get(y) ?? []), box])
  }
  return [...rows.keys()].toSorted((a, b) => a - b).map(y => rows.get(y))
}

test('a spliced protein a gene has through a shared mRNA alone is one row beside its own mRNA', async () => {
  const data = await render([
    ['gene', 1000, 3000, 'ID=a;Name=A'],
    ['mRNA', 1000, 3000, 'ID=ta;Parent=a'],
    ['CDS', 1000, 1400, 'ID=c1;Parent=ta'],
    ['CDS', 2000, 3000, 'ID=c1;Parent=ta'],
    ['mRNA', 1000, 6000, 'ID=tab;Name=TAB;Parent=a,b'],
    ['CDS', 1200, 1400, 'ID=c2;Parent=tab'],
    ['CDS', 1800, 2600, 'ID=c2;Parent=tab'],
    ['gene', 4000, 6000, 'ID=b;Name=B'],
    ['CDS', 4100, 4500, 'ID=c3;Parent=tab'],
    ['CDS', 5000, 5600, 'ID=c3;Parent=tab'],
  ])
  const own = [
    [1000, 1400],
    [2000, 3000],
  ]
  const second = [
    [1200, 1400],
    [1800, 2600],
  ]
  const rows = boxRows(data, 'A')
  expect(rows).toHaveLength(2)
  expect(rows).toEqual(expect.arrayContaining([own, second]))
  expect(boxRows(data, 'B')).toEqual([
    [
      [4100, 4500],
      [5000, 5600],
    ],
  ])
})

test('two shared mRNAs coding a gene two ways give it two proteins, and one coded twice is one', async () => {
  const rows: Row[] = [
    ['gene', 1000, 3000, 'ID=a;Name=A'],
    ['gene', 4000, 5000, 'ID=b;Name=B'],
    ...[1400, 1500].flatMap((end, i): Row[] => [
      ['mRNA', 900, 5100, `ID=t${i};Parent=a,b`],
      ['exon', 900, end, `Parent=t${i}`],
      ['CDS', 1200, end, `ID=ca${i};Parent=t${i}`],
      ['CDS', 2000, 2600, `ID=ca${i};Parent=t${i}`],
      ['CDS', 4000, 5000, `ID=cb${i};Parent=t${i}`],
    ]),
  ]
  const data = await render(rows)
  const { aminoAcidOverlay } = await render(rows, {}, true)
  expect(
    aminoAcidOverlay!.filter(aa => aa.aminoAcid === 'M' && aa.startBp === 4000),
  ).toMatchObject([{ proteinIndex: 0 }])
  expect(boxRows(data, 'A')).toEqual([
    [
      [1200, 1400],
      [2000, 2600],
    ],
    [
      [1200, 1500],
      [2000, 2600],
    ],
  ])
  expect(boxRows(data, 'B')).toHaveLength(1)
})

test('a CDS placed by position is never one of a gene on the other strand', () => {
  const rows: Row[] = [
    ['transcript', 900, 5100, 'ID=t;Name=T;Parent=a,b'],
    ['gene', 1000, 5000, 'ID=a;Name=A'],
    ['CDS', 1000, 5000, 'ID=ca;Parent=t'],
    ['gene', 2000, 3000, 'ID=b;Name=B', '-'],
    ['CDS', 2000, 3000, 'ID=cb;Parent=t', '-'],
  ]
  expect(featuresOf(rows).map(outline)).toEqual([
    ['A', ['ca']],
    ['B', ['cb']],
    ['T'],
  ])
})

test('Derives_from tells two genes apart where one lies within the other', () => {
  const rows: Row[] = [
    ['mRNA', 900, 5100, 'ID=t;Name=T;Parent=a,b'],
    ['gene', 1000, 5000, 'ID=a;Name=A'],
    ['CDS', 1000, 5000, 'ID=ca;Parent=t;Derives_from=a'],
    ['gene', 2000, 3000, 'ID=b;Name=B'],
    ['CDS', 2000, 3000, 'ID=cb;Parent=t;Derives_from=b'],
  ]
  expect(featuresOf(rows).map(outline)).toEqual([
    ['A', ['ca']],
    ['B', ['cb']],
    ['T'],
  ])
})

test('a childless gene of an operon shows its strand', async () => {
  const data = await render([operon, ['gene', 1000, 1100, 'Name=R;Parent=o']])
  expect(data.arrowFeatureIndices).toHaveLength(2)
})

test('an operon’s gene outside the window is no feature of it', async () => {
  const data = await render([operon, ...genes], {}, false, 2500)
  expect(names(data)).toEqual(['O', 'A'])
})

test('V(D)J segments stay the isoforms of their gene', async () => {
  const data = await render([
    ['gene', 1000, 3000, 'ID=g;Name=IGHV'],
    ['V_gene_segment', 1000, 3000, 'ID=v1;Parent=g'],
    ['exon', 1000, 3000, 'Parent=v1'],
    ['V_gene_segment', 1000, 2000, 'ID=v2;Parent=g'],
    ['exon', 1000, 2000, 'Parent=v2'],
  ])
  expect(names(data)).toEqual(['IGHV'])
  expect(data.flatbushItems[0]!.isoformStack!.isoformCount).toBe(2)
})

// One input per sequence, each a file whose rows name several parents, repeat,
// or leave out a phase or an ID
const inputs = Map.groupBy(
  readFileSync(require.resolve('./test_data/shared_parents.gff3'), 'utf8')
    .split('\n')
    .filter(line => line && !line.startsWith('#')),
  line => line.split('\t')[0]!,
)
inputs.set('BSGatlas', linesOf(shared))
inputs.set(
  'volvox',
  readFileSync(
    require.resolve('../../../test_data/volvox/volvox.sort.gff3'),
    'utf8',
  )
    .split('\n')
    .filter(line => line.startsWith('ctgA')),
)

const read = (lines: string[]) =>
  transcriptsOnce(parseLinesLazy(lines)).map(
    (f, i) => new Gff3Feature(f, `r-${i}`),
  )

const linesSaved = (lines: string[]) =>
  stringifyGFF3({
    features: drawnFeatures(read(lines), { start: 0, end: Infinity }),
    circularLengths: new Map(),
  })
    .split('\n')
    .slice(1)

const rowOf = (line: string) => {
  const [, , type, start, end] = line.split('\t')
  return [type, start, end].join(' ')
}

// The ID the save gives the lines of a CDS that has none is no change
const fieldOf = (f: Feature, field: string) =>
  String(f.get(field) ?? '').replace(/^r-.*/, '')

const tree = (f: Feature): string =>
  [
    ...['type', 'start', 'end', 'strand', 'id', 'name'].map(field =>
      fieldOf(f, field),
    ),
    `(${(f.get('subfeatures') ?? []).map(tree).toSorted().join(',')})`,
  ].join(' ')

test.each([...inputs.keys()])('%s saves with every row it has', input => {
  const lines = inputs.get(input)!
  const saved = linesSaved(lines)
  expect(new Set(saved.map(rowOf))).toEqual(new Set(lines.map(rowOf)))
  expect(saved.length).toBeGreaterThanOrEqual(lines.length)
})

// A row with an ID and children that is written under two parents takes the
// children of both, a CDS two genes both claim is under each, and a transcript
// naming a gene the file lacks loses the name
const changed = new Set([
  'peptides_two_genes',
  'two_operons',
  'utrs',
  'missing_parent',
])

test.each([...inputs.keys()].filter(input => !changed.has(input)))(
  '%s reads back as the features it was saved from',
  input => {
    const lines = inputs.get(input)!
    expect(read(linesSaved(lines)).map(tree).toSorted()).toEqual(
      read(lines).map(tree).toSorted(),
    )
  },
)

test('a gene of two operons is written under each, naming that one', () => {
  const written = linesSaved(inputs.get('two_operons')!)
    .map(line => line.split('\t')[8]!)
    .filter(attributes => attributes.startsWith('ID=a;'))
  expect(written.toSorted()).toEqual(['ID=a;Parent=o1', 'ID=a;Parent=o2'])
})

const idTree = (f: Feature): unknown => [
  f.get('id') ?? f.get('type'),
  ...(f.get('subfeatures') ?? []).map(idTree),
]

test.each([
  [
    'peptides_two_genes',
    'a CDS of two genes with both, its peptides under it',
    [
      ['a', ['c', ['m1'], ['m2']]],
      ['b', ['c', ['m1'], ['m2']]],
    ],
  ],
  [
    'leaf_two_genes',
    'a CDS or exon of two genes with both',
    [
      ['a', ['c']],
      ['b', ['c']],
      ['d', ['x1'], ['exon']],
      ['e', ['x1'], ['exon']],
    ],
  ],
  [
    'derives_from_mrna',
    'a CDS by position where Derives_from names no gene',
    [
      ['a', ['ca']],
      ['b', ['cb']],
      ['t', ['exon']],
    ],
  ],
  [
    'proteins_two_mrnas',
    'the lines of a CDS two mRNAs share once',
    [['g', ['t1'], ['c1', ['c1'], ['c1']], ['c2', ['c2']], ['t2']]],
  ],
  [
    'operon_in_region',
    'an mRNA out of an operon whose genes are not in it',
    [['R', ['o']], ['a'], ['b'], ['t', ['exon']]],
  ],
])('%s: places %s', (input, _, placed) => {
  expect(read(inputs.get(input)!).map(idTree)).toEqual(placed)
})

test('genes alike in place and attributes, with no ID, all draw', () => {
  const drawn = drawnFeatures(read(inputs.get('alike_genes')!), {
    start: 0,
    end: Infinity,
  })
  expect(new Set(drawn.map(f => f.id())).size).toBe(4)
})
