import { parseLinesLazy } from '@gmod/gff-nostream'
import createJexlInstance from '@jbrowse/core/util/jexl'
import SimpleFeature from '@jbrowse/core/util/simpleFeature'

import { stringifyBED } from '../../../packages/core/src/pluggableElementTypes/models/saveTrackFileTypes/bed.ts'
import { stringifyGBK } from '../../../packages/core/src/pluggableElementTypes/models/saveTrackFileTypes/genbank.ts'
import { stringifyGFF3 } from '../../../packages/core/src/pluggableElementTypes/models/saveTrackFileTypes/gff3.ts'
import { findGlyph } from '../../features/src/RenderFeatureDataRPC/glyphs/findGlyph.ts'
import { mockDisplayConfig } from '../../features/src/RenderFeatureDataRPC/testUtils.ts'
import { aggregateGtfFeatures, parseGtfToFeatures } from '../../gtf/src/util.ts'
import { geneGlyphShape } from '../../linear-comparative-view/src/MultiWaySyntenyDisplay/geneGlyph.ts'
import { Gff3Feature } from './Gff3Feature.ts'

import type { FeatureLayout } from '../../features/src/RenderFeatureDataRPC/types.ts'
import type { AbstractSessionModel, Feature } from '@jbrowse/core/util'

jest.mock('../../../packages/core/src/util/fetchSeq.ts', () => ({
  fetchSeq: jest.fn(async ({ start, end }: { start: number; end: number }) =>
    'A'.repeat(end - start),
  ),
}))

// NCBI's GTF and GFF3 of one gene, cut to the attributes that shape it
type Row = [type: string, start: number, end: number, attributes: string]

const gtfProtein = (
  transcript: string,
  protein: string,
  cds: [number, number][],
): Row[] => {
  const named = `${transcript}; protein_id "${protein}"`
  const start = cds[0]![0]
  const end = cds.at(-1)![1]
  return [
    ...cds.map(([s, e]): Row => ['CDS', s, e, named]),
    ['start_codon', start, start + 2, named],
    ['stop_codon', end + 1, end + 3, named],
  ]
}

const gff3Protein = (
  parent: string,
  protein: string,
  cds: [number, number][],
): Row[] =>
  cds.map(([s, e]) => [
    'CDS',
    s,
    e,
    `ID=cds-${protein};Parent=${parent};Name=${protein};protein_id=${protein}`,
  ])

const t = (n: number) => `transcript_id "unassigned_transcript_${n}"`

const genes: [name: string, gtf: Row[], gff3: Row[]][] = [
  [
    'measles P/V/C, whose V has no mRNA of its own',
    [
      ['gene', 1748, 3402, 'transcript_id ""; gene "P/V/C"'],
      ...gtfProtein(t(2), 'V', [
        [1807, 2499],
        [2499, 2702],
      ]),
      ['transcript', 1748, 3402, t(3)],
      ['exon', 1748, 3402, t(3)],
      ...gtfProtein(t(3), 'P', [[1807, 3327]]),
      ...gtfProtein(t(3), 'C', [[1829, 2386]]),
    ],
    [
      ['gene', 1748, 3402, 'ID=g;Name=P/V/C'],
      ...gff3Protein('g', 'V', [
        [1807, 2499],
        [2499, 2705],
      ]),
      ['mRNA', 1748, 3402, 'ID=t;Parent=g'],
      ['exon', 1748, 3402, 'ID=e;Parent=t'],
      ...gff3Protein('t', 'P', [[1807, 3330]]),
      ...gff3Protein('t', 'C', [[1829, 2389]]),
    ],
  ],
  [
    'RSV M2',
    [
      ['gene', 7609, 8568, 'transcript_id ""; gene "M2"'],
      ['transcript', 7609, 8568, t(9)],
      ['exon', 7609, 8568, t(9)],
      ...gtfProtein(t(9), 'M2-1', [[7618, 8202]]),
      ...gtfProtein(t(9), 'M2-2', [[8171, 8440]]),
    ],
    [
      ['gene', 7609, 8568, 'ID=g;Name=M2'],
      ['mRNA', 7609, 8568, 'ID=t;Parent=g'],
      ['exon', 7609, 8568, 'ID=e;Parent=t'],
      ...gff3Protein('t', 'M2-1', [[7618, 8205]]),
      ...gff3Protein('t', 'M2-2', [[8171, 8443]]),
    ],
  ],
]

const line = ([type, start, end, attributes]: Row) =>
  `c\tRefSeq\t${type}\t${start}\t${end}\t.\t+\t${/CDS|codon/.test(type) ? 0 : '.'}\t${attributes}`

function readGtf(rows: Row[]) {
  const [gene] = aggregateGtfFeatures({
    feats: parseGtfToFeatures(
      rows.map(([type, start, end, attributes]) => ({
        line: line([type, start, end, `gene_id "g1"; ${attributes};`]),
      })),
      (_r, i) => `${i}`,
    ),
    aggregateField: 'gene_name',
    refName: 'c',
    regionStart: 0,
    regionEnd: 1e6,
  })
  return new SimpleFeature(gene!)
}

const readGff3 = (lines: string[]) =>
  new Gff3Feature(
    parseLinesLazy(lines.filter(l => !l.startsWith('#')))[0]!,
    'g',
  )

const jexl = createJexlInstance()

const boxes = (layout: FeatureLayout): unknown => [
  layout.feature.get('type'),
  layout.feature.get('start'),
  layout.feature.get('end'),
  ...layout.children.map(boxes),
]

// a gene's rows are in the order of its file, which a GTF's are not
const byText = (rows: readonly unknown[]) =>
  rows.toSorted((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1))

function drawn(gene: Feature, transcriptMode: 'all' | 'representative') {
  const config = mockDisplayConfig({ transcriptMode })
  const { children } = findGlyph(gene, config)({ feature: gene, config, jexl })
  return byText(children.map(boxes))
}

async function views(gene: Feature) {
  const { transcript, full, thin } = geneGlyphShape(gene)
  const genbank = await stringifyGBK({
    features: [gene],
    sourceRecords: new Map(),
    circularLengths: new Map<string, number>(),
    regions: [],
    assemblyName: 'x',
    session: {
      assemblyManager: { get: () => undefined },
    } as unknown as AbstractSessionModel,
  })
  return {
    all: drawn(gene, 'all'),
    representative: drawn(gene, 'representative'),
    lane: [
      transcript.get('type'),
      transcript.get('start'),
      transcript.get('end'),
      full,
      thin,
    ],
    // without the name, which is a transcript's ID in one format and its
    // transcript_id in the other
    bed: byText(
      stringifyBED({ features: [gene] })
        .split('\n')
        .map(row => row.split('\t').toSpliced(3, 1).join(' ')),
    ),
    genbank: byText(genbank.match(/^ {5}(?:gene|mRNA|CDS|misc\w*) .*$/gm)!),
  }
}

describe.each(genes)('%s', (_name, gtfRows, gff3Rows) => {
  const gtf = readGtf(gtfRows)
  const gff3 = readGff3(gff3Rows.map(line))

  test('draws and saves from a GTF as from a GFF3', async () => {
    expect(await views(gtf)).toEqual(await views(gff3))
  })

  test('reads back the same from a GTF saved as GFF3', async () => {
    const saved = stringifyGFF3({
      features: [gtf],
      circularLengths: new Map(),
    })
    expect(await views(readGff3(saved.split('\n')))).toEqual(await views(gff3))
  })
})
